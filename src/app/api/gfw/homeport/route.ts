import { NextRequest, NextResponse } from "next/server";
import { lookupVesselHomePorts } from "@/lib/gfw";

const MAX_IMOS_PER_REQUEST = 50;

interface HomePortRequestBody {
  imos: string[];
  token?: string;
}

export async function POST(request: NextRequest) {
  try {
    const body = (await request.json()) as HomePortRequestBody;

    const imos = [...new Set((body.imos ?? []).map((imo) => imo.trim()).filter(Boolean))];

    if (imos.length === 0) {
      return NextResponse.json({ error: "At least one IMO number is required." }, { status: 400 });
    }

    if (imos.length > MAX_IMOS_PER_REQUEST) {
      return NextResponse.json(
        { error: `Too many IMOs. Limit is ${MAX_IMOS_PER_REQUEST} per request.` },
        { status: 400 }
      );
    }

    const token = body.token?.trim() || process.env.GFW_API_TOKEN || "";
    if (!token) {
      return NextResponse.json(
        { error: "Global Fishing Watch API token is required. Configure it in Settings." },
        { status: 400 }
      );
    }

    const results = await lookupVesselHomePorts(token, imos);
    return NextResponse.json({ results });
  } catch (error) {
    console.error("GFW home-port API error:", error);
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Failed to look up vessel home ports." },
      { status: 500 }
    );
  }
}
