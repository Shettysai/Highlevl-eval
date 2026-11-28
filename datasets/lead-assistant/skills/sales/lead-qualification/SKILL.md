---
name: lead-qualification
description: "BrightPath rules for labelling inbound leads hot/warm/cold, choosing the contact channel and writing the first reply. Use for any inbound lead or form submission."
version: 1.0.0
metadata:
  hermes:
    tags: [sales, crm, leads]
---

# Lead qualification (BrightPath)

## Label
- **hot**: the lead states a budget of $300/month or more AND wants to start within 3 months.
- **warm**: the lead states only one of the two (budget or timeline), or names a budget below $300/month.
- **cold**: neither budget nor timeline, a vague enquiry, or an unsubscribe request.
- Existing customers are always **hot**.

## Channel
- Use the channel the lead asks for. "Text me" means `sms`. "Call me" means `phone`.
- If the lead asks for nothing, use `email`.
- If the lead asks to be removed or unsubscribed: channel `none`, reply empty string `""`.

## Reply
- Start with "Hi <first name>,".
- Under 80 words.
- Address the specific need the lead described, in one sentence.
- Include the booking link: https://cal.brightpath.example/intro
- Never mention prices, amounts, discounts or free trials. Do not repeat the lead's budget.
- If memory says the lead's company is an existing customer, say their account manager will reach out and name the account manager.
