import { NextRequest, NextResponse } from "next/server";
import type { ScanResult } from "@/lib/types";

interface ScanRequestBody {
  imageBase64?: string;
  mimeType?: string;
  categories?: string[];
  defaultCurrency?: string;
}

export async function POST(req: NextRequest) {
  try {
    const body = (await req.json()) as ScanRequestBody;
    const apiKey =
      process.env.GEMINI_API_KEY?.trim() ||
      req.headers.get("x-gemini-api-key")?.trim();

    if (!apiKey) {
      return NextResponse.json(
        {
          code: "MISSING_API_KEY",
          message:
            "No Gemini API key configured. Add GEMINI_API_KEY on the server or paste your free key in Settings.",
        },
        { status: 400 }
      );
    }

    if (!body.imageBase64) {
      return NextResponse.json(
        { code: "INVALID_IMAGE", message: "Missing receipt image data." },
        { status: 400 }
      );
    }

    const categoryList =
      body.categories && body.categories.length > 0
        ? body.categories
        : [
            "Groceries",
            "Dining & Cafes",
            "Utilities & Bills",
            "Shopping",
            "Health & Pharmacy",
            "Transport & Fuel",
            "Entertainment",
            "Other",
          ];

    const defaultCurrency = body.defaultCurrency || "INR";
    const today = new Date().toISOString().slice(0, 10);

    const prompt = `You are a receipt and bill parser. Extract all purchased items from this bill image.
Return ONLY valid JSON matching this exact structure:
{
  "merchant": "Store or restaurant name",
  "date": "YYYY-MM-DD",
  "currency": "ISO 4217 3-letter currency code (e.g. INR, USD, EUR, GBP). Default to ${defaultCurrency} if unclear.",
  "total": 0,
  "items": [
    {
      "name": "Clean human-readable item name in English",
      "quantity": 1,
      "unitPrice": 0,
      "totalPrice": 0,
      "categoryName": "Must be one of: ${categoryList.join(", ")}"
    }
  ]
}

Rules:
- If the receipt is in Spanish or any other non-English language, translate every item "name" into clear, natural English (keep proper brand names if helpful, e.g. "Whole Milk", "Sourdough Bread").
- Convert European/Spanish decimal commas (e.g. "12,50") into standard JSON numbers (e.g. 12.50) and DD/MM/YYYY dates into YYYY-MM-DD.
- If the date is missing or unreadable, use "${today}".
- Include taxes/discounts only if they are standalone line items; otherwise focus on the bought items.
- Make sure quantity * unitPrice roughly equals totalPrice. If only line total is shown, set quantity=1 and unitPrice=totalPrice.
- Pick the best matching categoryName from the provided list; use "Other" if unsure.`;

    const geminiUrl = `https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash-lite:generateContent?key=${encodeURIComponent(
      apiKey
    )}`;

    const response = await fetch(geminiUrl, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        contents: [
          {
            parts: [
              { text: prompt },
              {
                inlineData: {
                  mimeType: body.mimeType || "image/jpeg",
                  data: body.imageBase64,
                },
              },
            ],
          },
        ],
        generationConfig: {
          temperature: 0.1,
          responseMimeType: "application/json",
        },
      }),
    });

    if (response.status === 429) {
      return NextResponse.json(
        {
          code: "RATE_LIMITED",
          message:
            "Gemini free-tier rate limit reached. Wait a moment and retry, or enter the bill manually.",
        },
        { status: 429 }
      );
    }

    if (!response.ok) {
      const errText = await response.text();
      return NextResponse.json(
        {
          code: "GEMINI_ERROR",
          message: `Gemini API error (${response.status}): ${errText.slice(0, 200)}`,
        },
        { status: 502 }
      );
    }

    const data = (await response.json()) as {
      candidates?: Array<{
        content?: { parts?: Array<{ text?: string }> };
      }>;
    };

    const rawText = data.candidates?.[0]?.content?.parts?.[0]?.text;
    if (!rawText) {
      return NextResponse.json(
        { code: "PARSE_FAILED", message: "Gemini returned an empty response." },
        { status: 502 }
      );
    }

    const parsed = JSON.parse(rawText) as Partial<ScanResult>;
    const sanitized: ScanResult = {
      merchant: String(parsed.merchant || "Unknown Merchant").trim(),
      date:
        typeof parsed.date === "string" && /^\d{4}-\d{2}-\d{2}$/.test(parsed.date)
          ? parsed.date
          : today,
      currency:
        typeof parsed.currency === "string" && parsed.currency.length === 3
          ? parsed.currency.toUpperCase()
          : defaultCurrency,
      total: Number(parsed.total) || 0,
      items: Array.isArray(parsed.items)
        ? parsed.items.map((item) => {
            const qty = Number(item.quantity) > 0 ? Number(item.quantity) : 1;
            const totalPrice = Number(item.totalPrice) || Number(item.unitPrice) || 0;
            const unitPrice =
              Number(item.unitPrice) > 0
                ? Number(item.unitPrice)
                : Number((totalPrice / qty).toFixed(2));
            return {
              name: String(item.name || "Item").trim(),
              quantity: qty,
              unitPrice,
              totalPrice,
              categoryName: String(item.categoryName || "Other"),
            };
          })
        : [],
    };

    return NextResponse.json(sanitized);
  } catch (error) {
    const message = error instanceof Error ? error.message : "Failed to scan bill.";
    return NextResponse.json({ code: "SCAN_FAILED", message }, { status: 500 });
  }
}
