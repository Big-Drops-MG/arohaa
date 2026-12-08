import type { DataExportLeadRow } from "@/features/data-export/model/data-export"

const PREFERRED_FIELD_ORDER = [
  "first_name",
  "last_name",
  "address",
  "city",
  "state",
  "dob",
] as const

const HIDDEN_FIELD_KEY_RE =
  /^(access_personal_info|delete_personal_info|opt_out_sale|are_you_agent|information_type|source_of_personal_info|submit|unnamed|compare_rates|receipt)$/i

const PHONE_FIELD_KEY_RE =
  /^(phone|mobile|tel|cell|telephone|phone_number|phonenumber|mobile_number)$/i

function isPhoneLeadFieldKey(key: string): boolean {
  const n = key.trim()
  if (!n) return false
  if (PHONE_FIELD_KEY_RE.test(n)) return true
  if (
    /phone|mobile|^tel$/i.test(n) &&
    !/telephone_consent|phone_type/i.test(n)
  ) {
    return /phone|mobile|tel|cell/i.test(n)
  }
  return false
}

const LABEL_OVERRIDES: Record<string, string> = {
  dob: "Date of Birth",
  "dob-0-month": "Date of Birth (Month)",
  "dob-0-day": "Date of Birth (Day)",
  "dob-0-year": "Date of Birth (Year)",
  dob_month: "Date of Birth (Month)",
  dob_day: "Date of Birth (Day)",
  dob_year: "Date of Birth (Year)",
  first_name: "First Name",
  last_name: "Last Name",
  zip: "Zip",
  zipcode: "Zip",
  zip_code: "Zip",
  postal: "Zip",
  email: "Email",
  phone: "Phone",
  address: "Address",
  city: "City",
  state: "State",
  utm_source: "UTM Source",
  utm_id: "UTM ID",
  utm_s1: "UTM S1",
  mac_id: "Fingerprint",
  submit: "Submit",
  unnamed: "Unknown Control",
}

export function discoverVisibleLeadFieldKeys(
  leads: Array<Pick<DataExportLeadRow, "fields">>
): string[] {
  const keys = new Set<string>()
  for (const lead of leads) {
    for (const key of Object.keys(lead.fields ?? {})) {
      const trimmed = key.trim()
      if (trimmed) keys.add(trimmed)
    }
  }
  return sortLeadFieldKeys([...keys])
}

export function sortLeadFieldKeys(keys: string[]): string[] {
  const preferred = new Map(
    PREFERRED_FIELD_ORDER.map((key, index) => [key, index])
  )
  return [...keys]
    .filter((key) => {
      const lower = key.trim().toLowerCase()
      if (lower === "first_name" || lower === "last_name") return false
      if (HIDDEN_FIELD_KEY_RE.test(lower)) return false
      if (isPhoneLeadFieldKey(lower)) return false
      return true
    })
    .sort((a, b) => {
      const ai = preferred.get(
        a.toLowerCase() as (typeof PREFERRED_FIELD_ORDER)[number]
      )
      const bi = preferred.get(
        b.toLowerCase() as (typeof PREFERRED_FIELD_ORDER)[number]
      )
      if (ai != null && bi != null) return ai - bi
      if (ai != null) return -1
      if (bi != null) return 1
      return a.localeCompare(b)
    })
}

export function humanizeLeadFieldLabel(key: string): string {
  const trimmed = key.trim()
  if (!trimmed) return ""
  const override = LABEL_OVERRIDES[trimmed.toLowerCase()]
  if (override) return override
  return trimmed
    .replace(/[_-]+/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .replace(/\b\w/g, (char) => char.toUpperCase())
}
