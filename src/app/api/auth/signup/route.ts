import { randomInt } from "node:crypto";
import { NextResponse } from "next/server";
import { getCurrencyOption } from "@/core/currency";
import { validatePasswordStrength } from "@/core/guards";
import { findDemoUserByEmail, registerDemoUser } from "@/lib/auth/demoUsers";
import { hashPassword } from "@/lib/auth/password";
import { createSessionToken, SESSION_COOKIE_NAME } from "@/lib/auth/session";
import { hashPinScrypt } from "@/lib/server/pinKdf";
import { STAFF_PUNCH_COOKIE } from "@/lib/server/staffPunchToken";
import { getSupabaseConfig } from "@/lib/server/supabaseClient";
import { dbCreateTenantAndOwner, dbFindUserByEmail } from "@/lib/server/supabaseStore";

function generateRandomSixDigitPin(): string {
  let pin = String(randomInt(100000, 1000000));
  while (pin === "100100") {
    pin = String(randomInt(100000, 1000000));
  }
  return pin;
}

export async function POST(req: Request) {
  try {
    const body = (await req.json()) as {
      fullName?: string;
      email?: string;
      password?: string;
      companyName?: string;
      ownerPin?: string;
      currency?: string;
    };

    const fullName = body.fullName?.trim() ?? "";
    const email = body.email?.trim().toLowerCase() ?? "";
    const password = body.password ?? "";
    const companyName = body.companyName?.trim() || "My Company";
    const providedPin = body.ownerPin?.trim() ?? "";
    const countryOpt = getCurrencyOption(body.currency);

    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!fullName || !emailRegex.test(email)) {
      return NextResponse.json({ error: "Valid name and work email are required" }, { status: 400 });
    }

    const strength = validatePasswordStrength(password);
    if (!strength.valid) {
      return NextResponse.json({ error: strength.reason }, { status: 400 });
    }

    let plainPin: string;
    let oneTimePin: string | undefined;
    if (providedPin) {
      if (!/^\d{6}$/.test(providedPin)) {
        return NextResponse.json({ error: "Executive PIN must be exactly 6 digits" }, { status: 400 });
      }
      if (providedPin === "100100") {
        return NextResponse.json({ error: "Default PIN 100100 is not allowed. Choose a private 6-digit PIN." }, { status: 400 });
      }
      plainPin = providedPin;
    } else {
      plainPin = generateRandomSixDigitPin();
      oneTimePin = plainPin;
    }

    const passwordHash = hashPassword(password);
    const ownerPinHash = await hashPinScrypt(plainPin);
    let userId: string;
    let orgId: string;

    if (getSupabaseConfig()) {
      const existing = await dbFindUserByEmail(email);
      if (existing) {
        return NextResponse.json({ error: "An account with this email already exists" }, { status: 409 });
      }
      const created = await dbCreateTenantAndOwner({
        fullName,
        email,
        passwordHash,
        companyName,
        ownerPinHash,
        mustChangePin: false,
        currency: countryOpt.code,
        timezone: countryOpt.timezone,
      });
      userId = created.userId;
      orgId = created.organizationId;
    } else {
      if (findDemoUserByEmail(email)) {
        return NextResponse.json({ error: "An account with this email already exists" }, { status: 409 });
      }
      orgId = `org_${crypto.randomUUID()}`;
      userId = `usr_${crypto.randomUUID()}`;
      registerDemoUser({
        userId,
        organizationId: orgId,
        email,
        fullName,
        companyName,
        role: "owner",
        passwordHash,
      });
    }

    const token = await createSessionToken({
      userId,
      organizationId: orgId,
      email,
      fullName,
      companyName,
      role: "owner",
      isDemo: false,
      mustChangePin: false,
    });

    const res = NextResponse.json({
      ok: true,
      oneTimePin,
      session: { userId, organizationId: orgId, email, fullName, companyName, role: "owner", isDemo: false, mustChangePin: false },
    });
    res.cookies.set(SESSION_COOKIE_NAME, token, {
      httpOnly: true,
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
      path: "/",
      maxAge: 7 * 86400,
    });
    res.cookies.set(STAFF_PUNCH_COOKIE, "", {
      httpOnly: true,
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
      path: "/",
      maxAge: 0,
    });
    return res;
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Invalid request";
    if (msg.includes("23505") || msg.includes("MULTIPLE_ACCOUNTS_FOR_EMAIL") || msg.toLowerCase().includes("duplicate")) {
      return NextResponse.json({ error: "An account with this email already exists" }, { status: 409 });
    }
    return NextResponse.json({ error: msg }, { status: 400 });
  }
}
