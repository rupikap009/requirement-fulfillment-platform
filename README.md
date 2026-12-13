# Assemble

Assemble is an early prototype for turning a real-world requirement into an editable, multi-provider fulfilment plan. It is intentionally focused on validating the requirement-first workflow before adding external services or claiming market validation.

## Run locally

```sh
npm install
npm run dev
```

Open the local URL printed by Vite. Create a requirement in plain language, review and edit its suggested components, and explore the provider suggestions.

## What works in this prototype

- Create requirements with a description, location, budget and optional deadline.
- Generate starter component suggestions using transparent, client-side rules for event-like requirements.
- Edit component titles, descriptions, service categories, priority and a single dependency.
- Save requirement drafts in browser `localStorage`.
- Filter illustrative provider profiles by category and search text.
- Mark a component as having a prepared quotation request.
- Use a responsive workspace shell across overview, requirements, provider discovery and collaboration views.

## Important limitations

- This is a frontend prototype. It has no backend, accounts, shared data, Firebase, AI provider, messaging, verification workflow, quotation delivery or collaboration persistence.
- Requirement suggestions are rule-based, not Gemini-generated. They are starting points, not inferred facts; review and edit them.
- Provider profiles are illustrative demo records, not real businesses. The interface labels them as demo profiles. Location matching is indicative only.
- Marking a quotation request does not contact a business or create a quotation. No provider replies, availability, prices, reviews or verification claims are generated.
- Browser `localStorage` is device-specific and is not suitable for sensitive information or production use.
- This prototype and its sample interactions do not establish that the market gap has been validated.

## Next product milestones

1. Validate the workflow with event organisers and local providers; replace demo profiles only with consented, real provider data.
2. Add a backend API and persistent data model with user authentication and role-based access.
3. Add validated structured AI extraction and clarification, with explicit user approval before saving proposed plans.
4. Implement provider onboarding, capability and capacity filters, and real enquiry/quotation workflows.
5. Add permission-scoped collaboration, execution tracking, audit history and administrative verification.

## Technology

- React + TypeScript + Vite
- Lucide icons
- CSS-based responsive UI
