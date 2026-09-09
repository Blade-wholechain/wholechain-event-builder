import { NextRequest, NextResponse } from "next/server";
import {
  getLocations,
  getProducts,
  summarizeLocationsForClaude,
  summarizeProductsForClaude,
} from "@/lib/wholechain";
import { filterMasterDataBySearch } from "@/lib/token-optimize";
import { buildLocationSearchText, buildProductSearchText } from "@/lib/master-data-search";
import type { WholechainConfig } from "@/lib/types";
import { DEFAULT_WHOLECHAIN_CONFIG } from "@/lib/types";

interface MasterDataRequestBody {
  type: "products" | "locations";
  search?: string;
  config?: Partial<WholechainConfig>;
}

export async function POST(request: NextRequest) {
  try {
    const body = (await request.json()) as MasterDataRequestBody;

    if (body.type !== "products" && body.type !== "locations") {
      return NextResponse.json({ error: "type must be products or locations." }, { status: 400 });
    }

    const config: WholechainConfig = {
      ...DEFAULT_WHOLECHAIN_CONFIG,
      ...body.config,
      environment: body.config?.environment ?? "sandbox",
      apiKey: body.config?.apiKey?.trim() || process.env.WHOLECHAIN_API_KEY || "",
    };

    if (!config.apiKey) {
      return NextResponse.json(
        { error: "Wholechain API key is required. Configure it in Settings." },
        { status: 400 }
      );
    }

    const search = body.search?.trim();

    if (body.type === "products") {
      const { products, count, meta } = await getProducts(config);
      const items = search
        ? filterMasterDataBySearch(products, search, buildProductSearchText)
        : products;
      return NextResponse.json({
        totalInAccount: count,
        returned: items.length,
        apiFetch: meta,
        items: summarizeProductsForClaude(items),
      });
    }

    const { locations, count, meta } = await getLocations(config);
    const items = search
      ? filterMasterDataBySearch(locations, search, buildLocationSearchText)
      : locations;
    return NextResponse.json({
      totalInAccount: count,
      returned: items.length,
      apiFetch: meta,
      items: summarizeLocationsForClaude(items),
    });
  } catch (error) {
    console.error("Master data API error:", error);
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Failed to load master data." },
      { status: 500 }
    );
  }
}
