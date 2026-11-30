"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { useFieldArray, useForm, useWatch, type FieldPath } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { useAccount, usePublicClient, useSignMessage, useWriteContract } from "wagmi";
import { isAddress, type Address, type PublicClient, type TransactionReceipt } from "viem";
import { Plus, Trash2 } from "lucide-react";
import { cotallyOrdersAbi, orderIdFromReceipt } from "@cotally/chain";
import {
  commitOffer,
  DELIVERY_DISCLAIMER,
  FULFILMENT_METHODS,
  PRODUCT_TYPES,
  OFFER_SCHEMA_ID,
  parseTokenAmount,
  formatTokenAmount,
  validateOfferTerms,
  LIMITS,
  type OfferSchedule,
  type PriceTier,
} from "@cotally/shared";
import { useVerifiedDeployment } from "@/hooks/use-chain-reads";
import { useTxFlow } from "@/hooks/use-tx-flow";
import { apiFetch } from "@/lib/api";
import { API_BASE_URL, deploymentFor, ENABLED_CHAIN_IDS, tokenSymbol } from "@/lib/config";
import { useNetworkStore } from "@/lib/store";
import { friendlyError } from "@/lib/errors";
import { orderHref, receiptHref } from "@/lib/order-id";
import { formatDateTime } from "@/lib/utils";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "../ui/card";
import { Button, buttonVariants } from "../ui/button";
import { Input, Textarea, Select, Label, FieldError } from "../ui/input";
import { Alert } from "../ui/alert";
import { TxStatus } from "../tx-status";
import { NetworkGuard, WalletButton } from "../wallet";
import { AddressDisplay, CopyButton, TxLink } from "../address";
import { PriceLadder } from "../price-ladder";
import { EconomicsPanel } from "./economics-panel";

const amountStr = z.string().trim().refine((s) => { try { return parseTokenAmount(s) > 0n; } catch { return false; } }, "Enter a positive amount with at most 6 decimals");
const intStr = (min: number, max: number) => z.coerce.number().int("Whole numbers only").min(min).max(max);

const formSchema = z.object({
  title: z.string().trim().min(3, "At least 3 characters").max(120),
  description: z.string().trim().min(10, "At least 10 characters").max(4000),
  productType: z.enum(PRODUCT_TYPES),
  unitLabel: z.string().trim().min(1, "Required").max(40),
  merchantDisplayName: z.string().trim().max(80),
  imageUrl: z.string().trim().max(500).refine((s) => s === "" || /^https:\/\/[^\s]+$/.test(s), "Must be an https:// URL"),
  fulfilmentMethod: z.enum(FULFILMENT_METHODS),
  fulfilmentDetails: z.string().trim().min(10, "At least 10 characters").max(2000),
  timeline: z.string().trim().min(1, "Required").max(200),
  merchantTerms: z.string().trim().min(10, "At least 10 characters").max(4000),
  ackDelivery: z.literal(true, { error: "You must acknowledge your delivery responsibility" }),
  basePrice: amountStr,
  minUnits: intStr(1, LIMITS.MAX_UNITS),
  maxUnits: intStr(1, LIMITS.MAX_UNITS),
  tiers: z.array(z.object({ threshold: intStr(1, LIMITS.MAX_UNITS), price: amountStr })).min(1, "Add at least one tier").max(LIMITS.MAX_TIERS),
  fundingDeadline: z.string().min(1, "Required"),
  acceptanceDeadline: z.string().min(1, "Required"),
  payoutAddress: z.string().trim().refine((s) => isAddress(s), "Enter a valid 0x address").refine((s) => !/^0x0{40}$/i.test(s), "Payout address cannot be zero"),
  confirmPayout: z.literal(true, { error: "Confirm the payout address is correct" }),
  confirmImmutable: z.literal(true, { error: "Confirm you understand these terms are permanent" }),
});
type FormValues = z.input<typeof formSchema>;

const STEPS: { title: string; fields: FieldPath<FormValues>[] }[] = [
  { title: "Product", fields: ["title", "description", "productType", "unitLabel", "merchantDisplayName", "imageUrl", "fulfilmentMethod", "fulfilmentDetails", "timeline", "merchantTerms", "ackDelivery"] },
  { title: "Pricing", fields: ["basePrice", "minUnits", "maxUnits", "tiers"] },
  { title: "Timing", fields: ["fundingDeadline", "acceptanceDeadline"] },
  { title: "Payout", fields: ["payoutAddress", "confirmPayout"] },
  { title: "Review & sign", fields: ["confirmImmutable"] },
];

const toLocalInput = (ms: number) => {
  const d = new Date(ms);
  d.setSeconds(0, 0);
  return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
};
const fromLocalInput = (s: string) => Math.floor(new Date(s).getTime() / 1000);

function safeAmount(s: string | undefined): bigint | null {
  try { return s ? parseTokenAmount(s) : null; } catch { return null; }
}

/** "online_session" → "Online session" for option labels (values stay the schema enums). */
const sentence = (v: string) => v.charAt(0).toUpperCase() + v.slice(1).replace(/_/g, " ");

export function CreateOffer() {
  const viewChainId = useNetworkStore((s) => s.viewChainId);
  const [chainId, setChainId] = useState<number>(viewChainId);
  const dep = deploymentFor(chainId);
  const verified = useVerifiedDeployment(chainId);
  const { address, chainId: walletChain } = useAccount();
  const client = usePublicClient({ chainId: chainId as never }) as PublicClient | undefined;
  const { signMessageAsync } = useSignMessage();
  const { writeContractAsync } = useWriteContract();
  const [step, setStep] = useState(0);
  const [metaState, setMetaState] = useState<{ phase: "idle" | "working" | "stored" | "failed" | "skipped"; message?: string }>({ phase: "idle" });
  const [created, setCreated] = useState<{ orderId: bigint; hash: string; linked: boolean } | null>(null);
  const [preError, setPreError] = useState<string | null>(null);
  const sym = tokenSymbol(chainId);

  const [now] = useState(() => Date.now());
  const [nowSec, setNowSec] = useState(() => Math.floor(Date.now() / 1000));
  useEffect(() => {
    const t = setInterval(() => setNowSec(Math.floor(Date.now() / 1000)), 15_000);
    return () => clearInterval(t);
  }, []);
  const form = useForm<FormValues>({
    resolver: zodResolver(formSchema),
    mode: "onTouched",
    defaultValues: {
      title: "", description: "", productType: "workshop", unitLabel: "seat", merchantDisplayName: "", imageUrl: "",
      fulfilmentMethod: "online_session", fulfilmentDetails: "", timeline: "", merchantTerms: "",
      ackDelivery: false as unknown as true,
      basePrice: "100", minUnits: 3, maxUnits: 20, tiers: [{ threshold: 5, price: "90" }, { threshold: 10, price: "80" }],
      fundingDeadline: toLocalInput(now + 3 * 86400_000), acceptanceDeadline: toLocalInput(now + 5 * 86400_000),
      payoutAddress: "", confirmPayout: false as unknown as true, confirmImmutable: false as unknown as true,
    },
  });
  const { register, formState: { errors }, trigger, setValue, getValues } = form;
  const tiersArray = useFieldArray({ control: form.control, name: "tiers" });
  // useWatch re-renders on every field change; terms are recomputed each render (no memo on mutable RHF values).
  useWatch({ control: form.control });
  const v = getValues();

  const terms = (() => {
    const base = safeAmount(v.basePrice);
    const tiers: PriceTier[] = (v.tiers ?? []).map((t) => ({ thresholdUnits: Number(t.threshold), pricePerUnit: safeAmount(t.price) ?? 0n }));
    if (base == null) return { base: null, tiers, issues: [{ field: "basePrice", message: "Invalid base price" }] };
    const issues = validateOfferTerms({
      baseUnitPrice: base, minUnits: Number(v.minUnits), maxUnits: Number(v.maxUnits), tiers,
      fundingDeadline: fromLocalInput(v.fundingDeadline), acceptanceDeadline: fromLocalInput(v.acceptanceDeadline),
      nowSeconds: nowSec, submissionBufferSeconds: 120,
    });
    return { base, tiers, issues };
  })();

  const pricingIssues = terms.issues.filter((i) => !i.field.includes("Deadline"));
  const schedule: OfferSchedule | null = terms.base && pricingIssues.length === 0 ? { baseUnitPrice: terms.base, minUnits: Number(v.minUnits), maxUnits: Number(v.maxUnits), tiers: terms.tiers } : null;
  const applySchedule = (s: OfferSchedule) => {
    setValue("minUnits", s.minUnits, { shouldValidate: true });
    setValue("maxUnits", s.maxUnits, { shouldValidate: true });
    tiersArray.replace(s.tiers.map((t) => ({ threshold: t.thresholdUnits, price: formatTokenAmount(t.pricePerUnit, 6, { minFraction: 0, group: false }) })));
  };

  const issuesFor = (prefix: string) => terms.issues.filter((i) => i.field.startsWith(prefix));
  const stepIssues = step === 1 ? terms.issues.filter((i) => !i.field.includes("Deadline")) : step === 2 ? terms.issues.filter((i) => i.field.includes("Deadline")) : [];

  const createTx = useTxFlow({
    key: `create:${chainId}:${address ?? ""}`,
    chainId,
    onConfirmed: async (receipt: TransactionReceipt) => {
      const info = orderIdFromReceipt(receipt, dep!.ordersAddress!);
      let linked = false;
      try {
        await apiFetch("/offers/link", { method: "POST", body: JSON.stringify({ chainId, contractAddress: dep!.ordersAddress, txHash: receipt.transactionHash }) });
        linked = true;
      } catch { /* indexer will pick it up; the on-chain link is valid regardless */ }
      setCreated({ orderId: info.orderId, hash: receipt.transactionHash, linked });
    },
  });

  async function next() {
    const ok = await trigger(STEPS[step]!.fields);
    if (!ok || stepIssues.length) return;
    setStep((s) => Math.min(s + 1, STEPS.length - 1));
    window.scrollTo({ top: 0 });
  }

  function buildMetadata() {
    const x = getValues();
    return commitOffer({
      schema: OFFER_SCHEMA_ID,
      title: x.title.trim(),
      description: x.description.trim(),
      productType: x.productType,
      unitLabel: x.unitLabel.trim(),
      unitsOffered: Number(x.maxUnits),
      ...(x.merchantDisplayName?.trim() ? { merchantDisplayName: x.merchantDisplayName.trim() } : {}),
      ...(x.imageUrl?.trim() ? { imageUrl: x.imageUrl.trim() } : {}),
      fulfilment: { method: x.fulfilmentMethod, details: x.fulfilmentDetails.trim(), timeline: x.timeline.trim() },
      merchantTerms: x.merchantTerms.trim(),
      deliveryDisclaimer: DELIVERY_DISCLAIMER,
    });
  }

  async function uploadMetadata(offer: ReturnType<typeof buildMetadata>) {
    setMetaState({ phase: "working" });
    try {
      const { data: ch } = await apiFetch<{ nonce: string; message: string }>("/auth/challenge", {
        method: "POST",
        body: JSON.stringify({ address, chainId, action: "offer.metadata.submit", subject: offer.offerHash }),
      });
      const signature = await signMessageAsync({ message: ch.message });
      await apiFetch("/offers/metadata", { method: "POST", body: JSON.stringify({ canonicalJson: offer.canonicalJson, offerHash: offer.offerHash, address, chainId, nonce: ch.nonce, signature }) });
      setMetaState({ phase: "stored" });
      return true;
    } catch (e) {
      setMetaState({ phase: "failed", message: friendlyError(e).message });
      return false;
    }
  }

  async function submit(skipMetadata = false) {
    setPreError(null);
    const ok = await trigger();
    if (!ok || terms.issues.length || !terms.base || !dep?.ordersAddress || !client || !address) return;
    let offer: ReturnType<typeof buildMetadata>;
    try {
      offer = buildMetadata();
    } catch (e) {
      setPreError(`Product description is invalid: ${e instanceof Error ? e.message : ""}`);
      return;
    }
    if (!skipMetadata && metaState.phase !== "stored") {
      const stored = API_BASE_URL ? await uploadMetadata(offer) : (setMetaState({ phase: "failed", message: "No API configured in this build." }), false);
      if (!stored) return; // user decides whether to continue without stored metadata
    }
    if (skipMetadata) setMetaState({ phase: "skipped" });
    const x = getValues();
    // Validate against the CHAIN clock, not the browser clock.
    const block = await client.getBlock();
    const issues = validateOfferTerms({
      baseUnitPrice: terms.base, minUnits: Number(x.minUnits), maxUnits: Number(x.maxUnits), tiers: terms.tiers,
      fundingDeadline: fromLocalInput(x.fundingDeadline), acceptanceDeadline: fromLocalInput(x.acceptanceDeadline),
      nowSeconds: Number(block.timestamp), submissionBufferSeconds: 60,
    });
    if (issues.length) { setPreError(`Terms are no longer valid against chain time: ${issues[0]!.message}`); return; }
    const args = [
      {
        payoutRecipient: x.payoutAddress as Address, offerHash: offer.offerHash, baseUnitPrice: terms.base,
        minUnits: Number(x.minUnits), maxUnits: Number(x.maxUnits),
        fundingDeadline: BigInt(fromLocalInput(x.fundingDeadline)), acceptanceDeadline: BigInt(fromLocalInput(x.acceptanceDeadline)),
      },
      terms.tiers,
    ] as const;
    try {
      await client.simulateContract({ account: address, address: dep.ordersAddress, abi: cotallyOrdersAbi, functionName: "createOrder", args });
    } catch (e) {
      setPreError(friendlyError(e).message);
      return;
    }
    await createTx.run(() => writeContractAsync({ chainId: chainId as never, address: dep.ordersAddress!, abi: cotallyOrdersAbi, functionName: "createOrder", args }));
  }

  if (created) {
    const url = typeof window !== "undefined" ? `${window.location.origin}${orderHref(chainId, created.orderId)}` : orderHref(chainId, created.orderId);
    return (
      <Card data-testid="create-success" className="overflow-hidden">
        <CardHeader className="space-y-3 p-7 sm:p-10">
          <p className="t-label">Published · {dep?.label}</p>
          <CardTitle className="text-[clamp(2.25rem,4.5vw,3.5rem)] leading-[1]">Offer #{created.orderId.toString()} is <em>live</em> on {dep?.label}</CardTitle>
          <CardDescription className="text-base">The order ID was read from the OrderCreated event in the successful transaction receipt.</CardDescription>
        </CardHeader>
        <CardContent className="space-y-5 px-7 pb-8 text-sm sm:px-10 sm:pb-10">
          <div className="flex items-center gap-2 rounded-full border border-border bg-muted/60 py-2 pl-5 pr-2">
            <span className="min-w-0 flex-1 truncate font-mono text-xs" data-testid="share-url">{url}</span>
            <CopyButton value={url} label="checkout link" />
          </div>
          <TxLink hash={created.hash} chainId={chainId} />
          {metaState.phase !== "stored" ? <Alert variant="warning" title="Description not stored">Buyers will see an integrity notice instead of your description. The on-chain offer is valid.</Alert> : null}
          {!created.linked ? <p className="text-xs text-muted-foreground">The discovery index will list this offer after its next scan.</p> : null}
          <div className="flex flex-wrap gap-2 pt-2">
            <Link className={buttonVariants()} href={orderHref(chainId, created.orderId)}>Open checkout</Link>
            <Link className={buttonVariants({ variant: "outline" })} href={receiptHref(chainId, created.orderId)}>Public receipt</Link>
          </div>
        </CardContent>
      </Card>
    );
  }

  const field = (name: FieldPath<FormValues>, label: string, el: React.ReactNode, hint?: string) => {
    const err = name.split(".").reduce<unknown>((acc, k) => (acc as Record<string, unknown> | undefined)?.[k], errors) as { message?: string } | undefined;
    return (
      <div className="space-y-2">
        <Label htmlFor={name}>{label}</Label>
        {el}
        {hint ? <p className="t-meta">{hint}</p> : null}
        <FieldError id={`${name}-error`} message={err?.message} />
      </div>
    );
  };
  const aria = (name: string) => ({ id: name, "aria-invalid": Boolean(name.split(".").reduce<unknown>((a, k) => (a as Record<string, unknown> | undefined)?.[k], errors)), "aria-describedby": `${name}-error` });
  const fd = formatDateTime(fromLocalInput(v.fundingDeadline) || 0);
  const ad = formatDateTime(fromLocalInput(v.acceptanceDeadline) || 0);

  return (
    <form onSubmit={(e) => e.preventDefault()} noValidate className="grid gap-8 lg:grid-cols-[240px_1fr] lg:gap-12">
      <ol className="-mx-1 flex gap-1 overflow-x-auto px-1 pb-1 lg:sticky lg:top-24 lg:flex-col lg:self-start lg:overflow-visible" aria-label="Steps">
        {STEPS.map((s, i) => (
          <li key={s.title}>
            <button type="button" onClick={() => i < step && setStep(i)} className={`group flex w-full items-baseline gap-3 whitespace-nowrap rounded-full px-3 py-2 text-left sm:px-4 text-[0.95rem] transition-colors lg:rounded-none lg:border-l-2 lg:px-4 lg:py-3 ${i === step ? "bg-primary text-primary-foreground lg:border-foreground lg:bg-transparent lg:text-foreground" : i < step ? "bg-muted lg:border-foreground/25 lg:bg-transparent lg:hover:border-foreground/60" : "text-muted-foreground lg:border-foreground/10"}`} aria-current={i === step ? "step" : undefined} disabled={i > step}>
              <span className="font-display text-[1.35rem] leading-none lg:text-[1.75rem]">{String(i + 1).padStart(2, "0")}</span> <span className={i === step ? "max-[389px]:sr-only" : "sr-only lg:not-sr-only"}>{s.title}</span>
            </button>
          </li>
        ))}
      </ol>

      <Card>
        <CardHeader className="space-y-3 p-6 sm:p-8">
          <p className="t-label">Step {step + 1} of {STEPS.length}</p>
          <CardTitle className="text-[clamp(2rem,3.5vw,2.75rem)] leading-[1.02]">{STEPS[step]!.title}</CardTitle>
          <CardDescription className="flex flex-wrap items-center gap-2">
            Network:{" "}
            <select aria-label="Network for this offer" className="h-8 rounded-full border border-foreground/20 bg-card px-3 text-sm disabled:opacity-70" value={chainId} onChange={(e) => setChainId(Number(e.target.value))} disabled={step > 0}>
              {ENABLED_CHAIN_IDS.map((id) => <option key={id} value={id}>{deploymentFor(id)!.label}</option>)}
            </select>
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-6 px-6 pb-6 sm:px-8 sm:pb-8">
          {verified.data && (verified.data.state === "failed" || verified.data.state === "disabled") ? <Alert variant="warning" title="Offer creation unavailable on this network">{verified.data.reason}</Alert> : null}

          {step === 0 ? (
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="sm:col-span-2">{field("title", "Product title", <Input {...register("title")} {...aria("title")} data-testid="f-title" />)}</div>
              <div className="sm:col-span-2">{field("description", "Description", <Textarea {...register("description")} {...aria("description")} data-testid="f-description" />, "Public and permanent. Do not include personal data.")}</div>
              {field("productType", "Product type", <Select {...register("productType")} {...aria("productType")}>{PRODUCT_TYPES.map((p) => <option key={p} value={p}>{sentence(p)}</option>)}</Select>)}
              {field("unitLabel", "Unit name", <Input {...register("unitLabel")} {...aria("unitLabel")} />, "e.g. seat, licence, box")}
              {field("fulfilmentMethod", "Delivery / access method", <Select {...register("fulfilmentMethod")} {...aria("fulfilmentMethod")}>{FULFILMENT_METHODS.map((p) => <option key={p} value={p}>{sentence(p)}</option>)}</Select>)}
              {field("timeline", "Fulfilment timeline", <Input {...register("timeline")} {...aria("timeline")} data-testid="f-timeline" />, "e.g. Within 7 days of acceptance")}
              <div className="sm:col-span-2">{field("fulfilmentDetails", "How buyers receive it", <Textarea {...register("fulfilmentDetails")} {...aria("fulfilmentDetails")} data-testid="f-fulfilment" />, "Explain the off-chain process. COTALLY cannot verify or enforce it.")}</div>
              <div className="sm:col-span-2">{field("merchantTerms", "Your terms", <Textarea {...register("merchantTerms")} {...aria("merchantTerms")} data-testid="f-terms" />)}</div>
              {field("merchantDisplayName", "Display name (optional, unverified)", <Input {...register("merchantDisplayName")} {...aria("merchantDisplayName")} data-testid="f-display-name" />)}
              {field("imageUrl", "Image URL (optional, https)", <Input {...register("imageUrl")} {...aria("imageUrl")} inputMode="url" />)}
              <div className="sm:col-span-2">
                <label className="flex cursor-pointer items-start gap-3 rounded-[12px] border border-border p-3.5 text-[0.9375rem] leading-snug transition-colors hover:border-foreground/30">
                  <input type="checkbox" className="mt-0.5 size-4 shrink-0 accent-[var(--ring)]" {...register("ackDelivery")} data-testid="f-ack" />
                  <span>I am solely responsible for delivering this offer off-chain. I understand buyers&apos; funds are released to me on acceptance and COTALLY does not verify delivery.</span>
                </label>
                <FieldError id="ackDelivery-error" message={errors.ackDelivery?.message} />
              </div>
            </div>
          ) : null}

          {step === 1 ? (
            <div className="space-y-5">
              <div className="grid gap-4 sm:grid-cols-3">
                {field("basePrice", `Maximum unit price (${sym})`, <Input {...register("basePrice")} {...aria("basePrice")} inputMode="decimal" data-testid="f-base" />, "Buyers deposit this per unit up front.")}
                {field("minUnits", "Minimum units to succeed", <Input {...register("minUnits")} {...aria("minUnits")} inputMode="numeric" data-testid="f-min" />)}
                {field("maxUnits", "Maximum units (sell-out)", <Input {...register("maxUnits")} {...aria("maxUnits")} inputMode="numeric" data-testid="f-max" />, `Up to ${LIMITS.MAX_UNITS}`)}
              </div>
              <fieldset className="space-y-3">
                <legend className="t-label mb-1">Discount tiers (total units funded → price per unit)</legend>
                {tiersArray.fields.map((f, i) => (
                  <div key={f.id} className="grid grid-cols-[1fr_1fr_auto] items-start gap-2">
                    <div>
                      <Label htmlFor={`tiers.${i}.threshold`} className="sr-only">Tier {i + 1} threshold</Label>
                      <Input {...register(`tiers.${i}.threshold` as const)} {...aria(`tiers.${i}.threshold`)} inputMode="numeric" placeholder="Units" data-testid={`f-tier-threshold-${i}`} />
                    </div>
                    <div>
                      <Label htmlFor={`tiers.${i}.price`} className="sr-only">Tier {i + 1} price</Label>
                      <Input {...register(`tiers.${i}.price` as const)} {...aria(`tiers.${i}.price`)} inputMode="decimal" placeholder={`Price (${sym})`} data-testid={`f-tier-price-${i}`} />
                    </div>
                    <Button type="button" variant="ghost" size="icon" aria-label={`Remove tier ${i + 1}`} onClick={() => tiersArray.remove(i)} disabled={tiersArray.fields.length <= 1}><Trash2 /></Button>
                    {[...issuesFor(`tiers.${i}.`)].map((iss) => <p key={iss.field} className="col-span-3 text-xs text-danger" role="alert">Tier {i + 1}: {iss.message}</p>)}
                  </div>
                ))}
                <Button type="button" variant="outline" size="sm" onClick={() => tiersArray.append({ threshold: Number(v.maxUnits) || 1, price: "" })} disabled={tiersArray.fields.length >= LIMITS.MAX_TIERS}><Plus /> Add tier</Button>
              </fieldset>
              {stepIssues.filter((i) => !i.field.startsWith("tiers.")).map((i) => <p key={i.field} className="text-xs text-danger" role="alert" data-testid="terms-issue">{i.message}</p>)}
              {terms.base && stepIssues.length === 0 ? (
                <PriceLadder baseUnitPrice={terms.base} tiers={terms.tiers} minUnits={Number(v.minUnits)} maxUnits={Number(v.maxUnits)} funded={0} symbol={sym} className="pt-2" />
              ) : null}
              <EconomicsPanel schedule={schedule} symbol={sym} onApply={applySchedule} />
              {terms.base && stepIssues.length === 0 ? (
                <table className="w-full text-sm tabular" data-testid="pricing-preview">
                  <caption className="mb-3 text-left t-meta">Exact outcome if funding closes at each tier boundary (example: a buyer with 1 unit)</caption>
                  <thead className="text-left"><tr><th className="t-label pb-2 font-normal">Total units</th><th className="t-label pb-2 font-normal">Price</th><th className="t-label pb-2 font-normal">Merchant receives</th><th className="t-label pb-2 font-normal">Rebate / unit</th></tr></thead>
                  <tbody className="divide-y divide-border border-y border-border">
                    {[{ thresholdUnits: Number(v.minUnits), pricePerUnit: terms.tiers.filter((t) => t.thresholdUnits <= Number(v.minUnits)).at(-1)?.pricePerUnit ?? terms.base }, ...terms.tiers.filter((t) => t.thresholdUnits > Number(v.minUnits))].map((t) => (
                      <tr key={t.thresholdUnits}><td className="py-2.5">{t.thresholdUnits}</td><td>{formatTokenAmount(t.pricePerUnit)}</td><td>{formatTokenAmount(t.pricePerUnit * BigInt(t.thresholdUnits))}</td><td>{formatTokenAmount(terms.base! - t.pricePerUnit)}</td></tr>
                    ))}
                  </tbody>
                </table>
              ) : null}
            </div>
          ) : null}

          {step === 2 ? (
            <div className="space-y-4">
              <div className="grid gap-4 sm:grid-cols-2">
                {field("fundingDeadline", "Funding deadline (your local time)", <Input type="datetime-local" {...register("fundingDeadline")} {...aria("fundingDeadline")} data-testid="f-funding" />, `${fd.utc}. Between 60 seconds and 30 days from now.`)}
                {field("acceptanceDeadline", "Acceptance deadline", <Input type="datetime-local" {...register("acceptanceDeadline")} {...aria("acceptanceDeadline")} data-testid="f-accept" />, `${ad.utc}. 60 seconds to 7 days after funding closes.`)}
              </div>
              {stepIssues.map((i) => <p key={i.field} className="text-xs text-danger" role="alert" data-testid="terms-issue">{i.message}</p>)}
              <Alert variant="info">Funding closes at the deadline, or immediately if the order sells out. You must accept strictly before the acceptance deadline or every buyer can claim a full refund. Allow yourself realistic time.</Alert>
            </div>
          ) : null}

          {step === 3 ? (
            <div className="space-y-4">
              {field("payoutAddress", "Payout address", <Input {...register("payoutAddress")} {...aria("payoutAddress")} className="font-mono" placeholder="0x…" data-testid="f-payout" />, "Proceeds can only ever be sent here. It cannot be changed after creation.")}
              {address ? <Button type="button" variant="outline" size="sm" onClick={() => setValue("payoutAddress", address, { shouldValidate: true })}>Use connected wallet</Button> : null}
              {address && v.payoutAddress && isAddress(v.payoutAddress) && v.payoutAddress.toLowerCase() !== address.toLowerCase() ? <Alert variant="warning">This payout address differs from your connected wallet. Double-check you control it.</Alert> : null}
              <label className="flex cursor-pointer items-start gap-3 rounded-[12px] border border-border p-3.5 text-[0.9375rem] leading-snug transition-colors hover:border-foreground/30"><input type="checkbox" className="mt-0.5 size-4 shrink-0 accent-[var(--ring)]" {...register("confirmPayout")} data-testid="f-confirm-payout" /> <span>I have checked the payout address and it is correct and nonzero.</span></label>
              <FieldError id="confirmPayout-error" message={errors.confirmPayout?.message} />
            </div>
          ) : null}

          {step === 4 && terms.base ? (
            <div className="space-y-4 text-sm" data-testid="review">
              <dl className="grid gap-x-8 gap-y-4 sm:grid-cols-2 [&>div]:border-t [&>div]:border-border [&>div]:pt-3 [&_dt]:mb-1">
                <div><dt className="t-label">Network</dt><dd>{dep?.label} (chain {chainId})</dd></div>
                <div><dt className="t-label">COTALLY contract</dt><dd>{dep?.ordersAddress ? <AddressDisplay address={dep.ordersAddress} chainId={chainId} full /> : "Not configured"}</dd></div>
                <div><dt className="t-label">Payment token</dt><dd>{dep?.tokenAddress ? <AddressDisplay address={dep.tokenAddress} chainId={chainId} full /> : "Not configured"}</dd></div>
                <div><dt className="t-label">Merchant (signer)</dt><dd>{address ? <AddressDisplay address={address} chainId={chainId} full /> : "Connect wallet"}</dd></div>
                <div><dt className="t-label">Payout address</dt><dd><AddressDisplay address={v.payoutAddress} chainId={chainId} full /></dd></div>
                <div><dt className="t-label">Base (deposit) price</dt><dd data-testid="review-base">{formatTokenAmount(terms.base)} {sym}</dd></div>
                <div><dt className="t-label">Units</dt><dd>min {String(v.minUnits)} · max {String(v.maxUnits)}</dd></div>
                <div><dt className="t-label">Tiers</dt><dd data-testid="review-tiers">{terms.tiers.map((t) => `${t.thresholdUnits}+ → ${formatTokenAmount(t.pricePerUnit)}`).join(" · ")}</dd></div>
                <div><dt className="t-label">Funding deadline</dt><dd>{fd.utc}</dd></div>
                <div><dt className="t-label">Acceptance deadline</dt><dd>{ad.utc}</dd></div>
                <div className="sm:col-span-2"><dt className="t-label">Offer hash (keccak256 of canonical description)</dt><dd className="break-all font-mono text-xs" data-testid="review-hash">{(() => { try { return buildMetadata().offerHash; } catch { return "invalid description"; } })()}</dd></div>
              </dl>
              <Alert variant="warning" title="These terms are permanent">After creation nobody can change prices, tiers, deadlines or the payout address. You can cancel only until the first buyer joins.</Alert>
              <label className="flex cursor-pointer items-start gap-3 rounded-[12px] border border-border p-3.5 text-[0.9375rem] leading-snug transition-colors hover:border-foreground/30"><input type="checkbox" className="mt-0.5 size-4 shrink-0 accent-[var(--ring)]" {...register("confirmImmutable")} data-testid="f-confirm-immutable" /> <span>I understand and want to publish this offer.</span></label>
              <FieldError id="confirmImmutable-error" message={errors.confirmImmutable?.message} />
              {!address ? <WalletButton /> : (
                <NetworkGuard chainId={chainId}>
                  <div className="space-y-3">
                    {metaState.phase === "working" ? <p role="status" className="text-muted-foreground">Sign the description authorisation in your wallet (this signature does not move funds)…</p> : null}
                    {metaState.phase === "stored" ? <Alert variant="success">Description stored and bound to its hash.</Alert> : null}
                    {metaState.phase === "failed" ? (
                      <Alert variant="warning" title="Could not store the description" live>
                        {metaState.message} You can retry, or publish the on-chain offer anyway. Buyers will then see a &ldquo;description unavailable&rdquo; notice.
                        <div className="pt-2"><Button type="button" size="sm" variant="outline" onClick={() => submit(true)} data-testid="create-without-metadata">Publish without stored description</Button></div>
                      </Alert>
                    ) : null}
                    {preError ? <Alert variant="danger" live>{preError}</Alert> : null}
                    <Button type="button" className="w-full" size="lg" onClick={() => submit(false)} disabled={verified.data?.state !== "verified" || walletChain !== chainId || ["signing", "pending"].includes(createTx.state.phase) || metaState.phase === "working"} data-testid="create-submit">
                      Create offer on-chain
                    </Button>
                    <TxStatus state={createTx.state} chainId={chainId} successText="Offer created. Reading the order ID from the receipt…" onReset={createTx.reset} onRecheck={createTx.recheck} />
                  </div>
                </NetworkGuard>
              )}
            </div>
          ) : null}

          <div className="flex justify-between border-t border-border pt-6">
            <Button type="button" variant="ghost" onClick={() => setStep((s) => Math.max(0, s - 1))} disabled={step === 0}>Back</Button>
            {step < STEPS.length - 1 ? <Button type="button" onClick={next} data-testid="next-step">Continue</Button> : null}
          </div>
        </CardContent>
      </Card>
    </form>
  );
}
