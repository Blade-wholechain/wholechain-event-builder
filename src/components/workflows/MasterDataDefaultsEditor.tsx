"use client";

import { useCallback, useEffect, useState, type ReactNode } from "react";
import { Loader2, Search, X } from "lucide-react";
import type {
  AppConfig,
  MasterDataRef,
  WholechainEventType,
  WorkflowMasterDataDefaults,
} from "@/lib/types";
import { cn } from "@/lib/cn";
import { buildLocationSearchText, buildProductSearchText, formatLocationDisplayLabel } from "@/lib/master-data-search";
import { filterMasterDataForTypeahead } from "@/lib/token-optimize";

interface MasterDataItem {
  id: string;
  name: string;
  gtin?: string;
  externalIdentifier?: string;
  tradePartnerName?: string;
  gln?: string;
  address?: {
    city?: string;
    state?: string;
    country?: string;
    displayAddress?: string;
  };
}

interface MasterDataDefaultsEditorProps {
  config: AppConfig;
  eventType?: WholechainEventType;
  value?: WorkflowMasterDataDefaults;
  onChange: (value: WorkflowMasterDataDefaults | undefined) => void;
  title?: string;
  description?: string;
  compact?: boolean;
}

function usesShipLocations(eventType?: WholechainEventType): boolean {
  return eventType === "receive" || eventType === "ship";
}

function usesSingleLocation(eventType?: WholechainEventType): boolean {
  return (
    eventType === "commission" ||
    eventType === "decommission" ||
    eventType === "transform" ||
    eventType === "aggregation" ||
    eventType === "disaggregation"
  );
}

function usesTransformProducts(eventType?: WholechainEventType): boolean {
  return eventType === "transform";
}

function usesStandardProducts(eventType?: WholechainEventType): boolean {
  return (
    eventType === "commission" ||
    eventType === "ship" ||
    eventType === "receive" ||
    eventType === "decommission" ||
    eventType === "transform"
  );
}

const WORKFLOW_DEFAULT_USAGE = {
  intro:
    "Each default below applies only to the event types listed for that field. Other stages in this workflow ignore fields that do not apply to them.",
  products:
    "Used for commission, ship, receive, decommission, and transform stages in this workflow, if you have any. For transform stages, prefer input and output products below instead of this list when both are set.",
  inputProducts: "Used only for transform stages in this workflow, if you have any.",
  outputProducts: "Used only for transform stages in this workflow, if you have any.",
  location:
    "Used for commission, decommission, and transform stages in this workflow, if you have any. Also used for aggregation and disaggregation stages. Not used for ship or receive — use ship-from and ship-to below for those.",
  shipFrom: "Used for ship and receive stages in this workflow, if you have any.",
  shipTo: "Used for ship and receive stages in this workflow, if you have any.",
} as const;

function FieldUsageHint({ children }: { children: ReactNode }) {
  return (
    <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed -mt-1">{children}</p>
  );
}

function locationSearchText(item: MasterDataItem): string {
  return buildLocationSearchText(item);
}

function productSearchText(item: MasterDataItem): string {
  return buildProductSearchText(item);
}

function ChipList({
  items,
  onRemove,
}: {
  items: MasterDataRef[];
  onRemove: (id: string) => void;
}) {
  if (!items.length) {
    return <p className="text-xs text-slate-400">None selected</p>;
  }

  return (
    <div className="flex flex-wrap gap-1.5">
      {items.map((item) => (
        <span
          key={item.id}
          className="inline-flex items-center gap-1 text-xs rounded-full bg-slate-100 dark:bg-slate-800 px-2 py-1"
        >
          <span className="font-medium">{item.name}</span>
          <span className="text-slate-400">({item.id})</span>
          <button
            type="button"
            onClick={() => onRemove(item.id)}
            className="text-slate-400 hover:text-red-500"
            aria-label={`Remove ${item.name}`}
          >
            <X className="w-3 h-3" />
          </button>
        </span>
      ))}
    </div>
  );
}

function LocationPicker({
  label,
  usageHint,
  selected,
  items,
  isLoading,
  search,
  onSearchChange,
  onSelect,
  onClear,
}: {
  label: string;
  usageHint?: string;
  selected?: MasterDataRef;
  items: MasterDataItem[];
  isLoading: boolean;
  search: string;
  onSearchChange: (value: string) => void;
  onSelect: (item: MasterDataItem) => void;
  onClear: () => void;
}) {
  const visibleItems = filterMasterDataForTypeahead(items, search, locationSearchText, 100);

  return (
    <div className="space-y-1.5">
      <label className="block text-xs font-medium text-slate-600 dark:text-slate-400">{label}</label>
      {usageHint && <FieldUsageHint>{usageHint}</FieldUsageHint>}
      {selected ? (
        <div className="flex items-center justify-between gap-2 rounded-lg border border-slate-200 dark:border-slate-700 px-2 py-1.5 text-xs">
          <span>
            <span className="font-medium">{selected.name}</span>{" "}
            <span className="text-slate-400">({selected.id})</span>
          </span>
          <button type="button" onClick={onClear} className="text-slate-400 hover:text-red-500">
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      ) : (
        <div className={cn("relative", search && items.length > 0 && "z-30")}>
          <Search className="absolute left-2 top-2 w-3.5 h-3.5 text-slate-400" />
          <input
            value={search}
            onChange={(e) => onSearchChange(e.target.value)}
            placeholder="Search locations..."
            className="w-full rounded-lg border border-slate-200 dark:border-slate-700 pl-7 pr-2 py-1.5 text-xs bg-white dark:bg-slate-950"
          />
          {isLoading && (
            <Loader2 className="absolute right-2 top-2 w-3.5 h-3.5 animate-spin text-slate-400" />
          )}
          {search && visibleItems.length > 0 && (
            <ul className="absolute z-50 mt-1 w-full max-h-40 overflow-y-auto rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 shadow-lg text-xs">
              {visibleItems.map((item) => (
                <li key={item.id}>
                  <button
                    type="button"
                    onClick={() => onSelect(item)}
                    className="w-full text-left px-2 py-1.5 hover:bg-slate-50 dark:hover:bg-slate-800"
                  >
                    <span className="font-medium">{formatLocationDisplayLabel(item)}</span>
                    <span className="text-slate-400 ml-1">({item.id})</span>
                    {item.tradePartnerName && item.name && item.tradePartnerName !== item.name && (
                      <span className="block text-slate-400">
                        {item.name}
                        {item.address?.city ? ` · ${item.address.city}` : ""}
                      </span>
                    )}
                  </button>
                </li>
              ))}
            </ul>
          )}
          {search && !isLoading && visibleItems.length === 0 && (
            <p className="absolute z-50 mt-1 w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-2 py-2 text-xs text-slate-500 shadow-lg">
              No locations match &ldquo;{search}&rdquo;
            </p>
          )}
        </div>
      )}
    </div>
  );
}

export function MasterDataDefaultsEditor({
  config,
  eventType,
  value,
  onChange,
  title = "Default products & locations",
  description = "Optional — pin Wholechain IDs this workflow should default to.",
  compact = false,
}: MasterDataDefaultsEditorProps) {
  const [enabled, setEnabled] = useState(Boolean(value));
  const [productSearch, setProductSearch] = useState("");
  const [inputProductSearch, setInputProductSearch] = useState("");
  const [outputProductSearch, setOutputProductSearch] = useState("");
  const [locationSearch, setLocationSearch] = useState("");
  const [shipFromSearch, setShipFromSearch] = useState("");
  const [shipToSearch, setShipToSearch] = useState("");
  const [products, setProducts] = useState<MasterDataItem[]>([]);
  const [locations, setLocations] = useState<MasterDataItem[]>([]);
  const [loadingProducts, setLoadingProducts] = useState(false);
  const [loadingLocations, setLoadingLocations] = useState(false);

  const showProducts = usesStandardProducts(eventType) || !eventType;
  const showTransformProducts = usesTransformProducts(eventType) || !eventType;
  const showShip = usesShipLocations(eventType) || !eventType;
  const showSingleLocation = usesSingleLocation(eventType) || !eventType;
  const isWorkflowWide = !eventType;

  const visibleProducts = filterMasterDataForTypeahead(
    products,
    productSearch,
    productSearchText,
    100
  );
  const visibleInputProducts = filterMasterDataForTypeahead(
    products,
    inputProductSearch,
    productSearchText,
    100
  );
  const visibleOutputProducts = filterMasterDataForTypeahead(
    products,
    outputProductSearch,
    productSearchText,
    100
  );

  const fetchMasterData = useCallback(
    async (type: "products" | "locations", search: string) => {
      if (!config.apiKey) return [];

      const response = await fetch("/api/master-data", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          type,
          search,
          config: { environment: config.environment, apiKey: config.apiKey },
        }),
      });

      const data = (await response.json()) as {
        items?: MasterDataItem[];
        error?: string;
      };

      if (!response.ok) {
        throw new Error(data.error || "Failed to load master data");
      }

      return data.items ?? [];
    },
    [config.apiKey, config.environment]
  );

  useEffect(() => {
    if (!enabled || !config.apiKey) return;
    setLoadingProducts(true);
    void fetchMasterData("products", "")
      .then(setProducts)
      .catch(() => setProducts([]))
      .finally(() => setLoadingProducts(false));
  }, [enabled, config.apiKey, fetchMasterData]);

  useEffect(() => {
    if (!enabled || !config.apiKey) return;
    setLoadingLocations(true);
    void fetchMasterData("locations", "")
      .then(setLocations)
      .catch(() => setLocations([]))
      .finally(() => setLoadingLocations(false));
  }, [enabled, config.apiKey, fetchMasterData]);

  const update = (patch: Partial<WorkflowMasterDataDefaults>) => {
    const next: WorkflowMasterDataDefaults = {
      ...value,
      ...patch,
      locations: patch.locations !== undefined ? patch.locations : value?.locations,
    };

    const isEmpty =
      !next.products?.length &&
      !next.inputProducts?.length &&
      !next.outputProducts?.length &&
      !next.locations?.location &&
      !next.locations?.shipFromLocation &&
      !next.locations?.shipToLocation;

    onChange(isEmpty ? undefined : next);
  };

  const addProduct = (
    item: MasterDataItem,
    field: "products" | "inputProducts" | "outputProducts"
  ) => {
    const current = value?.[field] ?? [];
    if (current.some((p) => p.id === item.id)) return;
    update({
      [field]: [...current, { id: item.id, name: item.name }],
    });
  };

  const removeProduct = (
    id: string,
    field: "products" | "inputProducts" | "outputProducts"
  ) => {
    update({
      [field]: (value?.[field] ?? []).filter((p) => p.id !== id),
    });
  };

  const setLocation = (
    field: keyof NonNullable<WorkflowMasterDataDefaults["locations"]>,
    item?: MasterDataItem
  ) => {
    update({
      locations: {
        ...value?.locations,
        [field]: item ? { id: item.id, name: item.name } : undefined,
      },
    });
  };

  if (!config.apiKey) {
    return (
      <div className="rounded-lg border border-amber-200 bg-amber-50 dark:border-amber-900/50 dark:bg-amber-950/30 px-3 py-2 text-xs text-amber-800 dark:text-amber-200">
        Configure your Wholechain API key in Settings to pin products and locations.
      </div>
    );
  }

  return (
    <div
      className={cn(
        "rounded-xl border border-slate-200 dark:border-slate-700",
        compact ? "p-3" : "p-4"
      )}
    >
      <div className="flex items-start justify-between gap-3 mb-3">
        <div>
          <h4 className="text-sm font-medium text-slate-900 dark:text-slate-100">{title}</h4>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">{description}</p>
        </div>
        <label className="inline-flex items-center gap-2 text-xs text-slate-600 dark:text-slate-300 shrink-0">
          <input
            type="checkbox"
            checked={enabled}
            onChange={(e) => {
              setEnabled(e.target.checked);
              if (!e.target.checked) onChange(undefined);
            }}
            className="rounded border-slate-300"
          />
          Enable
        </label>
      </div>

      {enabled && (
        <div className="space-y-4 overflow-visible">
          {isWorkflowWide && (
            <p className="text-xs text-slate-600 dark:text-slate-300 rounded-lg bg-slate-50 dark:bg-slate-900/60 border border-slate-100 dark:border-slate-800 px-3 py-2 leading-relaxed">
              {WORKFLOW_DEFAULT_USAGE.intro}
            </p>
          )}

          {showProducts && (
            <div className="space-y-2">
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-400">
                Product(s)
              </label>
              {isWorkflowWide && (
                <FieldUsageHint>{WORKFLOW_DEFAULT_USAGE.products}</FieldUsageHint>
              )}
              <ChipList
                items={value?.products ?? []}
                onRemove={(id) => removeProduct(id, "products")}
              />
              <div className="relative">
                <Search className="absolute left-2 top-2 w-3.5 h-3.5 text-slate-400" />
                <input
                  value={productSearch}
                  onChange={(e) => setProductSearch(e.target.value)}
                  placeholder="Search products to add..."
                  className="w-full rounded-lg border border-slate-200 dark:border-slate-700 pl-7 pr-2 py-1.5 text-xs bg-white dark:bg-slate-950"
                />
                {loadingProducts && (
                  <Loader2 className="absolute right-2 top-2 w-3.5 h-3.5 animate-spin text-slate-400" />
                )}
              </div>
              {productSearch && visibleProducts.length > 0 && (
                <ul className="max-h-32 overflow-y-auto rounded-lg border border-slate-200 dark:border-slate-700 text-xs">
                  {visibleProducts.map((item) => (
                    <li key={item.id}>
                      <button
                        type="button"
                        onClick={() => {
                          addProduct(item, "products");
                          setProductSearch("");
                        }}
                        className="w-full text-left px-2 py-1.5 hover:bg-slate-50 dark:hover:bg-slate-800"
                      >
                        <span className="font-medium">{item.name}</span>{" "}
                        <span className="text-slate-400">({item.id})</span>
                      </button>
                    </li>
                  ))}
                </ul>
              )}
              {productSearch && !loadingProducts && visibleProducts.length === 0 && (
                <p className="text-xs text-slate-500">No products match &ldquo;{productSearch}&rdquo;</p>
              )}
            </div>
          )}

          {showTransformProducts && (
            <>
              <div className="space-y-2">
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-400">
                  Input product(s)
                </label>
                {isWorkflowWide && (
                  <FieldUsageHint>{WORKFLOW_DEFAULT_USAGE.inputProducts}</FieldUsageHint>
                )}
                <ChipList
                  items={value?.inputProducts ?? []}
                  onRemove={(id) => removeProduct(id, "inputProducts")}
                />
                <div className="relative">
                  <input
                    value={inputProductSearch}
                    onChange={(e) => setInputProductSearch(e.target.value)}
                    placeholder="Search input products..."
                    className="w-full rounded-lg border border-slate-200 dark:border-slate-700 px-2 py-1.5 text-xs bg-white dark:bg-slate-950"
                  />
                </div>
                {inputProductSearch && visibleInputProducts.length > 0 && (
                  <ul className="max-h-24 overflow-y-auto rounded-lg border text-xs">
                    {visibleInputProducts.map((item) => (
                        <li key={`in-${item.id}`}>
                          <button
                            type="button"
                            onClick={() => {
                              addProduct(item, "inputProducts");
                              setInputProductSearch("");
                            }}
                            className="w-full text-left px-2 py-1 hover:bg-slate-50 dark:hover:bg-slate-800"
                          >
                            {item.name} ({item.id})
                          </button>
                        </li>
                      ))}
                  </ul>
                )}
                {inputProductSearch && visibleInputProducts.length === 0 && (
                  <p className="text-xs text-slate-500">
                    No products match &ldquo;{inputProductSearch}&rdquo;
                  </p>
                )}
              </div>
              <div className="space-y-2">
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-400">
                  Output product(s)
                </label>
                {isWorkflowWide && (
                  <FieldUsageHint>{WORKFLOW_DEFAULT_USAGE.outputProducts}</FieldUsageHint>
                )}
                <ChipList
                  items={value?.outputProducts ?? []}
                  onRemove={(id) => removeProduct(id, "outputProducts")}
                />
                <div className="relative">
                  <input
                    value={outputProductSearch}
                    onChange={(e) => setOutputProductSearch(e.target.value)}
                    placeholder="Search output products..."
                    className="w-full rounded-lg border border-slate-200 dark:border-slate-700 px-2 py-1.5 text-xs bg-white dark:bg-slate-950"
                  />
                </div>
                {outputProductSearch && visibleOutputProducts.length > 0 && (
                  <ul className="max-h-24 overflow-y-auto rounded-lg border text-xs">
                    {visibleOutputProducts.map((item) => (
                        <li key={`out-${item.id}`}>
                          <button
                            type="button"
                            onClick={() => {
                              addProduct(item, "outputProducts");
                              setOutputProductSearch("");
                            }}
                            className="w-full text-left px-2 py-1 hover:bg-slate-50 dark:hover:bg-slate-800"
                          >
                            {item.name} ({item.id})
                          </button>
                        </li>
                      ))}
                  </ul>
                )}
                {outputProductSearch && visibleOutputProducts.length === 0 && (
                  <p className="text-xs text-slate-500">
                    No products match &ldquo;{outputProductSearch}&rdquo;
                  </p>
                )}
              </div>
            </>
          )}

          {showSingleLocation && (
            <LocationPicker
              label="Location"
              usageHint={isWorkflowWide ? WORKFLOW_DEFAULT_USAGE.location : undefined}
              selected={value?.locations?.location}
              items={locations}
              isLoading={loadingLocations}
              search={locationSearch}
              onSearchChange={setLocationSearch}
              onSelect={(item) => {
                setLocation("location", item);
                setLocationSearch("");
              }}
              onClear={() => setLocation("location", undefined)}
            />
          )}

          {showShip && (
            <div className="grid gap-3 sm:grid-cols-2 overflow-visible">
              <LocationPicker
                label="Ship-from location"
                usageHint={isWorkflowWide ? WORKFLOW_DEFAULT_USAGE.shipFrom : undefined}
                selected={value?.locations?.shipFromLocation}
                items={locations}
                isLoading={loadingLocations}
                search={shipFromSearch}
                onSearchChange={setShipFromSearch}
                onSelect={(item) => {
                  setLocation("shipFromLocation", item);
                  setShipFromSearch("");
                }}
                onClear={() => setLocation("shipFromLocation", undefined)}
              />
              <LocationPicker
                label="Ship-to location"
                usageHint={isWorkflowWide ? WORKFLOW_DEFAULT_USAGE.shipTo : undefined}
                selected={value?.locations?.shipToLocation}
                items={locations}
                isLoading={loadingLocations}
                search={shipToSearch}
                onSearchChange={setShipToSearch}
                onSelect={(item) => {
                  setLocation("shipToLocation", item);
                  setShipToSearch("");
                }}
                onClear={() => setLocation("shipToLocation", undefined)}
              />
            </div>
          )}
        </div>
      )}
    </div>
  );
}
