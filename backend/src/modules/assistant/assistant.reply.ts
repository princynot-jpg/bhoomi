function includesAny(text: string, terms: string[]) {
  return terms.some((term) => text.includes(term));
}

export function getAssistantReply(question: string) {
  const text = question.toLowerCase().replace(/[^\p{L}\p{N}\s]/gu, " ").replace(/\s+/g, " ").trim();

  if (/^(hi|hello|hey|good morning|good afternoon|good evening)\b/.test(text)) {
    return "Welcome to Bhoomi Setu. I can guide you through parcel records, compensation, rehabilitation, account verification, maps, reports, and other workspace features. How can I help?";
  }

  if (includesAny(text, ["what is this app for", "what is this application for", "what does this app do", "what does this application do", "purpose of this app", "purpose of bhoomi setu", "about this app"])) {
    return "Bhoomi Setu is a land acquisition and management workspace for organizing project proposals, land parcels, compensation, rehabilitation cases, spatial insights, and reports. It helps authorized teams review information and track related workflows in one place.";
  }

  if (includesAny(text, ["legal", "law", "eligib", "statutory", "compensation rate", "how much compensation", "entitlement"])) {
    return "I can’t determine legal eligibility, compensation rates, or case-specific entitlements. Please check the applicable official guidance and consult the responsible authority.";
  }

  if (includesAny(text, ["verification", "verify my account", "pending registration", "approve account", "approval"])) {
    return "New registrations need review before the account is active. If your account is pending, contact your workspace administrator. Administrators can review requests from Account verification in the sidebar.";
  }

  if (includesAny(text, ["parcel", "survey number", "landowner", "land plot", "land record"])) {
    return "Open Land parcels from the sidebar to view or register a parcel. Use the page’s add/register action and enter the project, parcel reference, survey number, landholder, and area. Creating records requires an account with an assigned state and district. I can’t retrieve live parcel or owner records.";
  }

  if (includesAny(text, ["compensation", "award", "payment", "paid amount"])) {
    return "Open Compensation from the sidebar to view or register compensation records and update their workflow status. I can’t access live award or payment details, and I can’t determine legal rates or entitlements.";
  }

  if (includesAny(text, ["rehabilitation", "resettlement", "affected family"])) {
    return "Open Rehabilitation from the sidebar to view or register cases and track their workflow status. For decisions about eligibility or entitlements, check official guidance with the responsible authority.";
  }

  if (includesAny(text, ["workflow", "proposal", "project stage"])) {
    return "Choose Project workflow in the sidebar to view the project-stage progression. The current workflow view is illustrative; it does not save or update a live proposal.";
  }

  if (includesAny(text, ["map", "spatial", "gis", "boundary", "geojson"])) {
    return "Choose Spatial insights to explore map-based information. Land parcel boundaries can be provided when registering a parcel. Map imagery itself does not identify owners or addresses, and I can’t look up live parcel records.";
  }

  if (includesAny(text, ["report", "export", "download"])) {
    return "Choose Reports in the sidebar to open the reporting area. Available information depends on your account’s workspace access.";
  }

  if (includesAny(text, ["workspace", "what can", "help", "navigate", "where do i"])) {
    return "Use the sidebar to navigate Overview, Proposals, Project workflow, Land parcels, Compensation, Rehabilitation, Spatial insights, and Reports. Administrators also have Account verification. I can explain any of these sections.";
  }

  return "I can help you use Bhoomi Setu, including project workflows, parcel records, compensation, rehabilitation, account verification, maps, and reports. Please ask about one of these features or describe the task you’re trying to complete.";
}
