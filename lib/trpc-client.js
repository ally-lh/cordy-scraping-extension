const CORDY_DOMAIN = "https://app.cordy.sg";
const TRPC_ENDPOINT = `${CORDY_DOMAIN}/api/trpc-extension`;

// Helper to make tRPC calls
async function callTRPC(path, input = null, type = "query") {
  const url = new URL(`${TRPC_ENDPOINT}/${path}`);
  
  if (type === "query" && input) {
   url.searchParams.set("input", JSON.stringify({ json: input }));
  }

  const options = {
    method: type === "query" ? "GET" : "POST",
    credentials: "include",
    headers: {
      "Content-Type": "application/json",
    },
  };

  if (type === "mutation" && input) {
  options.body = JSON.stringify({ json: input });
  }

  const response = await fetch(url.toString(), options);
  
  if (!response.ok) {
    const error = await response.json();
    throw new Error(error.error?.message || "Request failed");
  }

  const data = await response.json();
  return data.result?.data;
}

// Auth functions
export async function checkAuth() {
  try {
    // Get the NextAuth session cookie from the website
    const cookie = await chrome.cookies.get({
      url: "https://app.cordy.sg",
      name: "__Secure-authjs.session-token"
    });

    console.log("Retrieved cookie:", cookie);

   
    if (!cookie?.value) return { authenticated: false, error: "not_logged_in" };

    // Use your helper to make the request correctly
    const data = await callTRPC("extension.verify");
    console.log("Auth verification response:", data);
    if (data.json.user) {
      // Store session data in extension storage
      await chrome.storage.local.set({
        user: data.json.user,
        authenticated: true,
      });

      return { authenticated: true, user: data.json.user };
    } else {
      return { authenticated: false, error: "insufficient_permissions" };
    }

  } catch (error) {
    console.error("Auth check failed:", error);
    return { authenticated: false, error: "network_error" };
  }
}


export async function getStoredAuth() {
  const result = await chrome.storage.local.get(["authenticated", "user"]);
  return result;
}

export async function clearAuth() {
  await chrome.storage.local.remove(["authenticated", "user"]);
}

// Extension-specific functions
export async function checkDuplicate(url_source) {
    
  return callTRPC("extension.checkDuplicate", { url_source: url_source });
}

export async function checkSlug(slug) {
    return callTRPC("extension.checkIfSlugExists", { slug: slug });
    }

export async function getMetadata() {
  return callTRPC("extension.getMetadata");
}

export async function analyzeContent(content) {
  console.log("Sending to TRPC:", {
  content: {
    content: content.content,
    metadata: content.metadata,
  }
});
  return callTRPC("extension.analyzeContent", { content: content.content, metadata: content.metadata }, "mutation");
}

export async function submitEvent(eventData) {
  return callTRPC("extension.submitEvent", eventData, "mutation");
}

export async function createOrganisation(orgData) {
  return callTRPC("extension.createOrganisation", orgData, "mutation");
}