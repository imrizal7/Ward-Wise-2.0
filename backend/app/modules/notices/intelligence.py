"""Government Notice Intelligence and Nepali-to-English Extraction Module.

Extracts structured information from official Nepali government notices (PDFs/Images):
- Ward: relevant ward number
- Who: issuing government authority
- What: tender, vacancy, announcement, or municipal activity
- Where: location or project area
- When: publication date and submission deadline
- Description: clear, professionally formatted English announcement
- Reference: tender / notice reference or chalani number
- Requirements: eligibility and submission requirements
- Contact: official contact details when present

When a field cannot be determined from the document, it outputs:
"Not specified in the original notice."
Flags uncertain OCR or AI extraction for human review.
"""

from dataclasses import dataclass, field
import logging
import os
import re
from typing import Any, Dict, List, Optional, Tuple
from pydantic import BaseModel, Field

from backend.app.modules.notices.normalization import (
    detect_script,
    nepali_to_latin_digits,
    normalize_devanagari_text,
)

logger = logging.getLogger("wardwise.notices.intelligence")

NOT_SPECIFIED = "Not specified in the original notice."


@dataclass
class NoticeIntelligenceResult:
    ward: Optional[int]
    who: str
    what: str
    where: str
    when: str
    published_date_bs: Optional[str]
    deadline_bs: Optional[str]
    description: str
    reference: str
    requirements: str
    contact: str
    title_nepali: str
    title_english: str
    category: str
    priority: str
    confidence: float
    warnings: List[str] = field(default_factory=list)

    def to_dict(self) -> Dict[str, Any]:
        return {
            "ward": self.ward,
            "who": self.who,
            "what": self.what,
            "where": self.where,
            "when": self.when,
            "published_date_bs": self.published_date_bs,
            "deadline_bs": self.deadline_bs,
            "description": self.description,
            "reference": self.reference,
            "requirements": self.requirements,
            "contact": self.contact,
            "title_nepali": self.title_nepali,
            "title_english": self.title_english,
            "category": self.category,
            "priority": self.priority,
            "confidence": self.confidence,
            "warnings": self.warnings,
        }


def _extract_ward(text: str, fallback_ward: Optional[int] = None) -> Tuple[Optional[int], Optional[str]]:
    # Match Devanagari numerals or Latin digits: वडा नं. ४, वडा नम्बर 4, Ward 4, Ward No. 4
    match = re.search(r"(?:वडा\s*(?:नं\.?|नम्बर)|Ward\s*(?:No\.?)?)\s*([०-९\d]+)", text, re.IGNORECASE)
    if match:
        raw_digits = match.group(1)
        latin_str = nepali_to_latin_digits(raw_digits)
        try:
            val = int(latin_str)
            if 1 <= val <= 35:
                return val, None
        except ValueError:
            pass
    if fallback_ward is not None:
        return fallback_ward, None
    return None, "Ward number was not specified in the original notice."


def _extract_who(lines: List[str], text: str, fallback_issuer: Optional[str] = None) -> Tuple[str, Optional[str]]:
    # Look for municipal/ward authority in header lines
    authority_keywords = [
        "महानगरपालिका",
        "उपमहानगरपालिका",
        "नगरपालिका",
        "गाउँपालिका",
        "वडा कार्यालय",
        "मन्त्रालय",
        "विभाग",
        "जिल्ला प्रशासन",
        "कार्यालय",
        "Metropolitan City",
        "Sub-Metropolitan City",
        "Municipality",
        "Ward Office",
        "Ministry",
        "Department",
    ]
    primary_issuer = ""
    sub_office = ""
    for i, line in enumerate(lines[:6]):
        clean_ln = line.strip().lstrip("श्री ")
        if any(kw in clean_ln for kw in authority_keywords) and len(clean_ln) >= 5:
            if not primary_issuer:
                primary_issuer = clean_ln
                # Check if next line is a ward office or sub-office
                if i + 1 < len(lines):
                    next_ln = lines[i + 1].strip()
                    if ("वडा" in next_ln or "कार्यालय" in next_ln or "शाखा" in next_ln) and len(next_ln) >= 5:
                        sub_office = next_ln
                break

    if primary_issuer:
        full_issuer = f"{primary_issuer}, {sub_office}" if sub_office else primary_issuer
        return full_issuer[:255], None

    if fallback_issuer:
        return fallback_issuer, None
    return NOT_SPECIFIED, "Issuing government authority not clearly identified in notice."


def _extract_what_and_category(text: str) -> Tuple[str, str, str, str]:
    """Returns (what_label, category, default_priority, title_ne_hint)."""
    text_lower = text.lower()

    # Tender / Procurement
    if any(k in text for k in ["बोलपत्र", "दरभाउपत्र", "सिलबन्दी", "ठेक्का", "खरिद", "बिड"]) or any(
        k in text_lower for k in ["tender", "quotation", "procurement", "bid", "bidding"]
    ):
        return (
            "Tender & Procurement Announcement (बोलपत्र / सिलबन्दी दरभाउपत्र)",
            "tender",
            "high",
            "सिलबन्दी दरभाउपत्र आह्वानको सूचना",
        )
    # Vacancy / Recruitment
    if any(k in text for k in ["कर्मचारी आवश्यकता", "पदपूर्ति", "दरखास्त आह्वान", "विज्ञापन"]) or any(
        k in text_lower for k in ["vacancy", "recruitment", "job opening", "post vacancy"]
    ):
        return (
            "Staff Recruitment & Vacancy Notice (कर्मचारी आवश्यकता / दरखास्त)",
            "vacancy",
            "high",
            "कर्मचारी आवश्यकता सम्बन्धी सूचना",
        )
    # Public Hearing / Assembly
    if any(k in text for k in ["सार्वजनिक सुनुवाइ", "वडा भेला", "छलफल", "योजना तर्जुमा"]) or any(
        k in text_lower for k in ["public hearing", "ward assembly", "citizen meeting", "town hall"]
    ):
        return (
            "Public Hearing & Civic Assembly (सार्वजनिक सुनुवाइ / वडा भेला)",
            "public_hearing",
            "normal",
            "सार्वजनिक सुनुवाइ तथा वडा भेला सम्बन्धी सूचना",
        )
    # Infrastructure / Water / Roads
    if any(k in text for k in ["सडक स्तरोन्नति", "ढल निकास", "खानेपानी", "कालोपत्रे", "मर्मत"]) or any(
        k in text_lower for k in ["road", "drainage", "water supply", "paving", "infrastructure"]
    ):
        return (
            "Civic Infrastructure & Maintenance (पूर्वाधार तथा विकास निर्माण)",
            "infrastructure",
            "normal",
            "पूर्वाधार निर्माण तथा विकास कार्य सम्बन्धी सूचना",
        )
    # Health / Vaccination
    if any(k in text for k in ["खोप", "स्वास्थ्य शिविर", "स्वास्थ्य", "डेङ्गु", "महामारी"]) or any(
        k in text_lower for k in ["vaccination", "health camp", "health", "immunization", "medical"]
    ):
        return (
            "Public Health & Medical Notice (स्वास्थ्य तथा खोप कार्यक्रम)",
            "health",
            "urgent",
            "स्वास्थ्य तथा खोप कार्यक्रम सम्बन्धी सूचना",
        )
    # Tax / Revenue
    if any(k in text for k in ["सम्पत्ति कर", "व्यवसाय कर", "राजश्व", "छुट", "मालपोत"]) or any(
        k in text_lower for k in ["tax", "revenue", "property tax", "business tax", "discount"]
    ):
        return (
            "Municipal Tax & Revenue Notice (सम्पत्ति तथा व्यवसाय कर सम्बन्धी सूचना)",
            "tax",
            "normal",
            "कर तथा राजश्व सम्बन्धी सूचना",
        )

    return ("Official Municipal Notice (वडा तथा नगर स्तरीय सूचना)", "general", "normal", "सूचना")


def _extract_where(text: str, who: str, ward: Optional[int]) -> Tuple[str, Optional[str]]:
    # Look for location indicators: काठमाडौँ, धुलिखेल, बालुवाटार, धुम्बाराही, बनेपा, etc.
    locations = [
        "धुलिखेल",
        "काठमाडौँ",
        "काभ्रेपलाञ्चोक",
        "काभ्रे",
        "ललितपुर",
        "भक्तपुर",
        "बालुवाटार",
        "धुम्बाराही",
        "चाबहिल",
        "बनेपा",
        "पनौती",
        "चौतारा",
        "पोखरा",
    ]
    matched = [loc for loc in locations if loc in text]

    # Specific street/tole patterns (excluding lines that are subject headers)
    area_match = re.search(r"(?:भित्र पर्ने|स्थित|अन्तर्गत)?\s*([^\n,।:]{3,40}(?:खण्ड|सडक|टोल|क्षेत्र|मार्ग|गाउँ))", text)
    area_str = area_match.group(1).strip() if area_match else ""
    if area_str.startswith("विषय"):
        area_str = ""

    parts = []
    if area_str and len(area_str) <= 60:
        parts.append(area_str)
    if ward:
        parts.append(f"वडा नं. {ward}")
    for m in matched[:2]:
        if m not in parts and m not in area_str:
            parts.append(m)

    if parts:
        return ", ".join(parts), None

    if who != NOT_SPECIFIED:
        return f"{who} कार्यक्षेत्र", None

    return NOT_SPECIFIED, "Project location / area was not specified in the original notice."


def _extract_dates(text: str) -> Tuple[Optional[str], Optional[str], str, List[str]]:
    warnings = []

    # Publication Date BS: मिति: २०८३-०८-२५ or २०८३/०८/२५
    pub_bs = None
    pub_match = re.search(r"मिति[:\s]*([०-९\d]{4}[/\-][०-९\d]{1,2}[/\-][०-९\d]{1,2})", text)
    if not pub_match:
        pub_match = re.search(r"\b(२०[७-८][०-९][/\-][०-९\d]{1,2}[/\-][०-९\d]{1,2})\b", text)
    if pub_match:
        pub_bs = nepali_to_latin_digits(pub_match.group(1)).replace("/", "-")
    else:
        # Check for AD date
        ad_match = re.search(r"(?:Date|Dated)[:\s]*(\d{4}[-/]\d{1,2}[-/]\d{1,2})", text, re.IGNORECASE)
        if ad_match:
            pub_bs = ad_match.group(1).replace("/", "-")
        else:
            warnings.append("Notice does not specify a clear publication date.")

    # Deadline: म्याद १५ दिन or अन्तिम मिति २०८३-०९-१० or within 15 days
    deadline_bs = None
    dl_days_match = re.search(r"([०-९\d]+)\s*दिन\s*भित्र", text)
    if not dl_days_match:
        dl_days_match = re.search(r"(?:म्याद|अवधि)[:\s]*([०-९\d]+)\s*दिन", text)
    if not dl_days_match:
        dl_days_match = re.search(r"within\s*([0-9]+)\s*days", text, re.IGNORECASE)

    dl_date_match = re.search(r"(?:अन्तिम मिति|पेश गर्ने|म्याद)[:\s]*[^\n(]*?(२०[७-८][०-९][/\-][०-९\d]{1,2}[/\-][०-९\d]{1,2})", text)
    if not dl_date_match:
        # Search all dates in text after publication date
        all_dates = re.findall(r"\b(२०[७-८][०-९][/\-][०-९\d]{1,2}[/\-][०-९\d]{1,2})\b", text)
        distinct_dates = []
        for d in all_dates:
            d_clean = nepali_to_latin_digits(d).replace("/", "-")
            if d_clean not in distinct_dates:
                distinct_dates.append(d_clean)
        if len(distinct_dates) > 1 and pub_bs in distinct_dates:
            other_dates = [d for d in distinct_dates if d != pub_bs]
            dl_date_match_val = other_dates[-1]
        elif len(distinct_dates) > 1:
            dl_date_match_val = distinct_dates[1]
        else:
            dl_date_match_val = None
    else:
        dl_date_match_val = dl_date_match.group(1)

    if dl_date_match_val:
        deadline_date = nepali_to_latin_digits(dl_date_match_val).replace("/", "-")
        if dl_days_match:
            days = nepali_to_latin_digits(dl_days_match.group(1))
            deadline_bs = f"{deadline_date} BS (within {days} days)"
        else:
            deadline_bs = f"{deadline_date} BS"
    elif dl_days_match:
        days = nepali_to_latin_digits(dl_days_match.group(1))
        deadline_bs = f"Within {days} days of notice publication"

    when_parts = []
    if pub_bs:
        when_parts.append(f"Published Date: {pub_bs} BS")
    else:
        when_parts.append(f"Published Date: {NOT_SPECIFIED}")

    if deadline_bs:
        when_parts.append(f"Submission Deadline: {deadline_bs}")
    else:
        when_parts.append(f"Submission Deadline: {NOT_SPECIFIED}")

    when_summary = " | ".join(when_parts)
    return pub_bs, deadline_bs, when_summary, warnings


def _extract_reference(text: str) -> Tuple[str, Optional[str]]:
    # पत्र संख्या: २०८२/०८३, चलानी नं. ४१२ or Ref No: ...
    patterns = [
        r"((?:पत्र\s*संख्या|प\.सं\.)[:\s]*[^\n,।]+[,\s]*(?:चलानी\s*नं\.?|च\.नं\.)[:\s]*[^\n,।]+)",
        r"((?:चलानी\s*नं\.?|च\.नं\.)[:\s]*[^\n,।]+)",
        r"((?:पत्र\s*संख्या|प\.सं\.)[:\s]*[^\n,।]+)",
        r"((?:Notice\s*No\.?|Ref\s*No\.?|Tender\s*No\.?)[:\s]*[^\n,]+)",
    ]
    for pat in patterns:
        m = re.search(pat, text, re.IGNORECASE)
        if m:
            clean = m.group(1).strip()
            if len(clean) >= 4:
                return clean, None

    return NOT_SPECIFIED, "Reference / Chalani number was not specified in the original notice."


def _extract_requirements(text: str) -> Tuple[str, Optional[str]]:
    req_items = []
    # Check common Nepal government document criteria
    if "कर चुक्ता" in text or "tax clearance" in text.lower():
        req_items.append("Tax clearance certificate (कर चुक्ता प्रमाणपत्र)")
    if "फर्म दर्ता" in text or "company registration" in text.lower():
        req_items.append("Firm / Company registration certificate (फर्म दर्ता प्रमाणपत्र)")
    if "इजाजतपत्र" in text or "license" in text.lower():
        req_items.append("Authorized work license (इजाजतपत्र)")
    if "भ्याट" in text or "प्यान" in text or "vat" in text.lower() or "pan" in text.lower():
        req_items.append("PAN / VAT registration (भ्याट/प्यान दर्ता)")

    # Check deposit / bid security
    sec_match = re.search(r"(धरौटी\s*(?:रकम)?[:\s]*रु\.?\s*[०-९\d,\-]+|\bbid\s*security[:\s]*NPR\s*[\d,]+)", text, re.IGNORECASE)
    if sec_match:
        req_items.append(f"Bid security deposit ({sec_match.group(1).strip()})")

    # Look for bullet points if any
    bullet_matches = re.findall(r"(?:[१-९\d]\.|\*|-)\s*([^\n।]+)", text)
    for b in bullet_matches[:3]:
        clean_b = b.strip()
        if any(w in clean_b for w in ["कागजात", "प्रमाणपत्र", "योग्यता", "अनुभव", "नागरिकता", "दर्ता"]) and clean_b not in req_items:
            req_items.append(clean_b)

    if req_items:
        return "; ".join(req_items), None
    return NOT_SPECIFIED, "Eligibility and submission requirements were not specified in the original notice."


def _extract_contact(lines: List[str], text: str) -> Tuple[str, Optional[str]]:
    contacts = []
    # Phone numbers
    phone_match = re.search(r"(?:फोन|सम्पर्क|Phone|Tel)[:\s]*([०-९\d\-\s,]{7,25})", text, re.IGNORECASE)
    if phone_match:
        clean_phone = nepali_to_latin_digits(phone_match.group(1).strip())
        contacts.append(f"Phone: {clean_phone}")

    # Email
    email_match = re.search(r"([a-zA-Z0-9_.+-]+@[a-zA-Z0-9-]+\.[a-zA-Z0-9-.]+)", text)
    if email_match:
        contacts.append(f"Email: {email_match.group(1)}")

    if contacts:
        return ", ".join(contacts), None
    return NOT_SPECIFIED, "Contact phone and email were not specified in the original notice."


def extract_notice_intelligence(
    raw_text: str,
    filename: str,
    fallback_ward: Optional[int] = None,
    fallback_issuer: Optional[str] = None,
) -> NoticeIntelligenceResult:
    """Parse notice document text, translate Nepali concepts, extract 9 required fields."""
    norm_text = normalize_devanagari_text(raw_text or "")
    lines = [ln.strip() for ln in norm_text.splitlines() if ln.strip()]

    warnings: List[str] = []

    # 1. Ward
    ward, ward_warn = _extract_ward(norm_text, fallback_ward)
    if ward_warn:
        warnings.append(ward_warn)

    # 2. Who
    who, who_warn = _extract_who(lines, norm_text, fallback_issuer)
    if who_warn:
        warnings.append(who_warn)

    # 3. What & Category
    what, category, priority, title_ne_hint = _extract_what_and_category(norm_text)

    # 4. Where
    where, where_warn = _extract_where(norm_text, who, ward)
    if where_warn:
        warnings.append(where_warn)

    # 5. When
    pub_bs, deadline_bs, when_summary, date_warns = _extract_dates(norm_text)
    warnings.extend(date_warns)

    # 6. Reference
    ref, ref_warn = _extract_reference(norm_text)
    if ref_warn:
        warnings.append(ref_warn)

    # 7. Requirements
    reqs, req_warn = _extract_requirements(norm_text)
    if req_warn:
        warnings.append(req_warn)

    # 8. Contact
    contact, contact_warn = _extract_contact(lines, norm_text)
    if contact_warn:
        warnings.append(contact_warn)

    # 9. Titles
    # Derive Nepali title from subject line or first few lines
    subject_match = re.search(r"विषय[:\s]*([^\n।]+)", norm_text)
    if subject_match:
        derived_title_ne = subject_match.group(1).strip()
    elif len(lines) >= 3:
        derived_title_ne = lines[2] if len(lines[2]) >= 10 else f"{who}: {title_ne_hint}"
    else:
        derived_title_ne = f"{who} - {title_ne_hint}"
    derived_title_ne = derived_title_ne[:500]

    # Derive English title
    base_file = os.path.splitext(filename)[0].replace("_", " ").replace("-", " ").strip().title()
    if category == "tender":
        derived_title_en = f"Tender Invitation: {what.split('(')[0].strip()}"
    elif category == "vacancy":
        derived_title_en = f"Vacancy Announcement: {what.split('(')[0].strip()}"
    elif category == "public_hearing":
        derived_title_en = f"Public Hearing & Assembly Notice: Ward {ward if ward else 'Office'}"
    else:
        derived_title_en = f"Official Notice: {base_file if len(base_file) >= 5 else what.split('(')[0].strip()}"

    # 10. Clear English announcement synthesis
    desc_lines = [
        f"OFFICIAL GOVERNMENT ANNOUNCEMENT: {derived_title_en.upper()}",
        f"Issuing Authority: {who}",
        f"Subject / Activity: {what}",
        f"Project Area / Location: {where}",
        f"Ward: {'Ward ' + str(ward) if ward else NOT_SPECIFIED}",
        f"Notice Dates: {when_summary}",
        f"Official Reference No.: {ref}",
        f"Eligibility & Requirements: {reqs}",
        f"Official Inquiries / Contact: {contact}",
        "",
        "Overview & Instructions:",
        f"This official notice has been published by {who} for public information and compliance. "
        f"Eligible citizens and organizations are requested to review the requirements and submit all relevant documentation before the stipulated deadline. "
        "For additional clarification, please refer to the attached official document or contact the ward office directly.",
    ]
    description = "\n".join(desc_lines)

    # Confidence evaluation
    known_fields = sum(
        1
        for val in [
            ward is not None,
            who != NOT_SPECIFIED,
            where != NOT_SPECIFIED,
            pub_bs is not None,
            ref != NOT_SPECIFIED,
            reqs != NOT_SPECIFIED,
            contact != NOT_SPECIFIED,
        ]
        if val
    )
    confidence = round(0.40 + (known_fields / 7.0) * 0.55, 2)
    if confidence < 0.70:
        warnings.append(f"Notice extraction confidence is moderate ({confidence:.2f}); manual review recommended.")

    # Mixed script check
    script, ratio = detect_script(norm_text)
    if script == "mixed":
        warnings.append(f"Mixed Nepali-English text detected ({ratio:.0%} Devanagari).")

    return NoticeIntelligenceResult(
        ward=ward,
        who=who,
        what=what,
        where=where,
        when=when_summary,
        published_date_bs=pub_bs,
        deadline_bs=deadline_bs,
        description=description,
        reference=ref,
        requirements=reqs,
        contact=contact,
        title_nepali=derived_title_ne,
        title_english=derived_title_en[:500],
        category=category,
        priority=priority,
        confidence=confidence,
        warnings=warnings,
    )


class GeminiNoticeStructuredSchema(BaseModel):
    ward: Optional[int] = None
    who: str = NOT_SPECIFIED
    what: str = NOT_SPECIFIED
    where: str = NOT_SPECIFIED
    when: str = NOT_SPECIFIED
    published_date_bs: Optional[str] = None
    deadline_bs: Optional[str] = None
    description: str = ""
    reference: str = NOT_SPECIFIED
    requirements: str = NOT_SPECIFIED
    contact: str = NOT_SPECIFIED
    title_nepali: str = ""
    title_english: str = ""
    category: str = "general"
    priority: str = "normal"
    confidence: float = 0.90
    warnings: List[str] = Field(default_factory=list)


async def extract_notice_intelligence_async(
    raw_text: str,
    filename: str = "",
    fallback_ward: Optional[int] = None,
    fallback_issuer: Optional[str] = None,
    ai_provider: Optional[Any] = None,
) -> NoticeIntelligenceResult:
    """Extract structured notice intelligence, using Gemini AI if available and falling back to NLP."""
    from backend.app.core.config import settings

    provider = ai_provider
    if provider is None and getattr(settings, "GEMINI_API_KEY", ""):
        try:
            from backend.app.modules.ai.gemini_adapter import GeminiAdapter
            provider = GeminiAdapter()
        except Exception as init_err:
            logger.warning(f"Could not initialize GeminiAdapter for notice intelligence: {init_err}")

    if provider is not None and getattr(settings, "GEMINI_API_KEY", ""):
        try:
            prompt = (
                "You are an expert bilingual government document intelligence engine for Nepal municipalities and ward offices. "
                "Analyze this official notice text and extract the following 9 key fields with high precision: \n"
                "1. ward: Ward number integer if explicitly mentioned (e.g. 4), otherwise null. \n"
                "2. who: Full issuing government entity in Nepali/English. \n"
                "3. what: Specific subject, tender, vacancy, public hearing, or municipal activity. \n"
                "4. where: Project area or municipal location. \n"
                "5. when: Publication date and submission deadline (state both BS and AD if available). \n"
                "6. published_date_bs: Publication date in YYYY-MM-DD or YYYY/MM/DD BS if present. \n"
                "7. deadline_bs: Submission deadline in YYYY-MM-DD or YYYY/MM/DD BS if present. \n"
                "8. description: A clear, comprehensive, and professionally formatted English government announcement explaining the notice. \n"
                "9. reference: Chalani number or Patra Sankhya (official reference number). \n"
                "10. requirements: Eligibility criteria, tax clearance, VAT, registration, or bid security requirements. \n"
                "11. contact: Official phone numbers, email, or physical office contact information. \n"
                "12. title_nepali: Clear official Nepali headline. \n"
                "13. title_english: Clear professional English headline. \n"
                "14. category: Exactly one of 'tender', 'vacancy', 'public_hearing', 'infrastructure', 'health', 'tax', or 'general'. \n"
                "15. priority: 'urgent', 'high', or 'normal'. \n\n"
                "CRITICAL INSTRUCTION: If any field cannot be determined from the provided text, output exactly: "
                f"'{NOT_SPECIFIED}'. Do NOT hallucinate or invent missing details.\n\n"
                f"Document Source Text:\n{raw_text[:12000]}"
            )
            ai_res: GeminiNoticeStructuredSchema = await provider.generate_structured(
                prompt=prompt,
                response_schema=GeminiNoticeStructuredSchema,
            )
            return NoticeIntelligenceResult(
                ward=ai_res.ward if ai_res.ward is not None else fallback_ward,
                who=ai_res.who if ai_res.who != NOT_SPECIFIED else (fallback_issuer or NOT_SPECIFIED),
                what=ai_res.what,
                where=ai_res.where,
                when=ai_res.when,
                published_date_bs=ai_res.published_date_bs,
                deadline_bs=ai_res.deadline_bs,
                description=ai_res.description or ai_res.title_english,
                reference=ai_res.reference,
                requirements=ai_res.requirements,
                contact=ai_res.contact,
                title_nepali=ai_res.title_nepali or "सरकारी सूचना",
                title_english=ai_res.title_english or "Official Notice",
                category=ai_res.category,
                priority=ai_res.priority,
                confidence=ai_res.confidence,
                warnings=ai_res.warnings,
            )
        except Exception as ai_err:
            logger.warning(f"Gemini structured intelligence extraction failed ({type(ai_err).__name__}); using NLP extractor: {ai_err}")

    # Baseline NLP / regex extraction fallback
    return extract_notice_intelligence(
        raw_text=raw_text,
        filename=filename,
        fallback_ward=fallback_ward,
        fallback_issuer=fallback_issuer,
    )
