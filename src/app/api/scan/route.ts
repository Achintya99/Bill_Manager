import { NextRequest, NextResponse } from "next/server";
import { sanitizeScanResult } from "@/lib/scan";
import { bearerToken, verifyFirebaseIdToken } from "@/lib/server/auth";

interface ScanRequestBody {
  imageBase64?: string;
  mimeType?: string;
  categories?: string[];
  defaultCurrency?: string;
}

export async function POST(req: NextRequest) {
  try {
    // Only signed-in users of this app may scan: otherwise anyone could use the server's Gemini key.
    const uid = await verifyFirebaseIdToken(
      bearerToken(req.headers.get("authorization")),
      process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID
    );
    if (!uid) {
      return NextResponse.json(
        { code: "UNAUTHORIZED", message: "Please sign in again to scan bills." },
        { status: 401 }
      );
    }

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

    const prompt = `You are a receipt and bill parser. Extract all purchased items from this bill image.
Return ONLY valid JSON matching this exact structure:
{
  "merchant": "Store or restaurant name",
  "date": "YYYY-MM-DD, or null if no date is printed or it is unreadable",
  "currency": "ISO 4217 3-letter currency code (e.g. INR, USD, EUR, GBP). Default to ${defaultCurrency} if unclear.",
  "total": "The grand total printed on the receipt, as a number, or null if unreadable",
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
- If the date is missing or unreadable, set "date" to null. Never guess a date.
- Include taxes/discounts only if they are standalone line items; otherwise focus on the bought items. A discount line has a negative totalPrice.
- Items sold by weight may be printed over two lines (e.g. "PATATA" then "0,722 kg 1,90 €/kg 1,37"): that is one item with quantity 0.722 and unitPrice 1.90.
- Make sure quantity * unitPrice roughly equals totalPrice. If only line total is shown, set quantity=1 and unitPrice=totalPrice.
- Pick the best matching categoryName from the provided list; use "Other" if unsure.`;

    const geminiUrl =
      "https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash-lite:generateContent";

    const response = await fetch(geminiUrl, {
      method: "POST",
      // The key goes in a header, not the URL, so it doesn't end up in request logs.
      headers: { "Content-Type": "application/json", "x-goog-api-key": apiKey },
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

    let parsed: Parameters<typeof sanitizeScanResult>[0];
    try {
      parsed = JSON.parse(rawText);
    } catch {
      return NextResponse.json(
        { code: "PARSE_FAILED", message: "Gemini's answer could not be read. Try again or enter the bill manually." },
        { status: 502 }
      );
    }
    const sanitized = sanitizeScanResult(parsed, defaultCurrency);

    return NextResponse.json(sanitized);
  } catch (error) {
    const message = error instanceof Error ? error.message : "Failed to scan bill.";
    return NextResponse.json({ code: "SCAN_FAILED", message }, { status: 500 });
  }
}
