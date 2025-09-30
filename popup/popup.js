


import { 
  checkAuth, 
  checkDuplicate, 
  getMetadata,
  submitEvent,
  createOrganisation ,
  checkSlug,
    analyzeContent
} from '../lib/trpc-client.js';

let metadata = null;
let currentUser = null;
let CORDY_DOMAIN = "https://app.cordy.sg";
// Initialize
document.addEventListener('DOMContentLoaded', async () => {
  await checkAuthentication();
  setupEventListeners();
});

async function checkAuthentication() {
  const result = await chrome.storage.local.get(['authenticated', 'user']);
  
  if (result.authenticated && result.user) {
    currentUser = result.user;
    showMainScreen();
    await loadMetadata();
  } else {
    try {
      const authResult = await checkAuth();
      if (authResult.authenticated) {
        currentUser = authResult.user;
        showMainScreen();
        await loadMetadata();
      } else {
        showAuthScreen(authResult.error);
      }
    } catch (error) {
      showAuthScreen("network_error");
    }
  }
}

function showAuthScreen(errorType = null) {
  document.getElementById('auth-screen').classList.remove('hidden');
  document.getElementById('main-screen').classList.add('hidden');
  
  const errorEl = document.getElementById('auth-error');
  if (errorType === "insufficient_permissions") {
    errorEl.textContent = "Your account doesn't have CORDY role permissions.";
  } else {
    errorEl.textContent = "Please log in to your Cordy account.";
  }
  errorEl.classList.remove('hidden');
}

function showMainScreen() {
  document.getElementById('auth-screen').classList.add('hidden');
  document.getElementById('main-screen').classList.remove('hidden');
  document.getElementById('user-info').textContent = 
    `Logged in as ${currentUser.email} (${currentUser.role})`;
}

async function loadMetadata() {
  try {
    metadata = await getMetadata();
    console.log('Metadata received:', metadata); // Debug: see what you actually got
    
populateCheckboxes('zone-checkboxes', metadata?.json.zones || [], 'zones');
populateCheckboxes('type-checkboxes', metadata?.json.types || [], 'types');

    populateOrganisationList('organisation-list', metadata?.json.organisations || []);

  } catch (error) {
    console.error("Failed to load metadata:", error);
  }
}

function populateCheckboxes(containerId, options, name) {
  const container = document.getElementById(containerId);
  container.innerHTML = ''; // Clear old

  options.forEach(opt => {
    const label = document.createElement('label');
    label.classList.add('checkbox-label');

    const input = document.createElement('input');
    input.type = 'checkbox';
    input.name = name;
    input.value = opt.airtable_id || opt.name || opt.zone || opt.type; // depends on API
    input.dataset.label = opt.name || opt.zone || opt.type;

    // Enforce max 2 selection
    input.addEventListener('change', () => {
      const checked = container.querySelectorAll('input[type="checkbox"]:checked');
      if (checked.length > 2) {
        input.checked = false; // undo selection
        alert("You can select a maximum of 2.");
      }
    });

    label.appendChild(input);
    label.appendChild(document.createTextNode(" " + (opt.name || opt.zone || opt.type)));
    container.appendChild(label);
  });
}


function populateOrganisationList(datalistId, organisations) {
  const datalist = document.getElementById(datalistId);
  datalist.innerHTML = ''; // Clear previous options

 (organisations).map((opt) => {
    const option = document.createElement('option');
    option.value = opt.organisation; // user sees this as suggestion
    datalist.appendChild(option);
  });
}

function setupEventListeners() {
    const CORDY_DOMAIN = "https://app.cordy.sg"
  document.getElementById('login-btn')?.addEventListener('click', () => {
    chrome.tabs.create({ url: `${CORDY_DOMAIN}/auth/signin` });
  });

  document.getElementById('analyze-btn')?.addEventListener('click', analyzeCurrentPage);
  document.getElementById('cancel-btn')?.addEventListener('click', resetForm);
  document.getElementById('form')?.addEventListener('submit', handleSubmit);
  document.getElementById('add-org-btn')?.addEventListener('click', handleAddOrganisation);
}

async function analyzeCurrentPage() {
  const statusDiv = document.getElementById('status-message');
  const loading = document.getElementById('loading');
  // When starting to analyze
document.getElementById('analyze-btn').disabled = true;

  loading.classList.remove('hidden');
  statusDiv.textContent = '';

  try {
    // Get the current active tab
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });

    if (!tab || !tab.id) {
      throw new Error("No active tab found.");
    }

    console.log("Checking URL for duplicates:", tab.url);

    // Check for duplicates via tRPC
    const duplicateCheck = await checkDuplicate(tab.url);
    if (duplicateCheck.json?.exists) {
      statusDiv.innerHTML = '<span class="error">This event already exists in the database!</span>';
      return;
    }



    // Inject content script into tab to ensure listener exists
    await chrome.scripting.executeScript({
      target: { tabId: tab.id },
      files: ["content/content.js"]
    });


    // Send message to content script to extract page content
    const response = await chrome.tabs.sendMessage(tab.id, { action: "extractContent" });

    console.log("Page content extracted:", response.content);

    // Analyze content via tRPC
    const analysis = await analyzeContent({
      content: JSON.parse(JSON.stringify(response.content)),
      metadata: metadata
    });

    console.log("Analysis result:", analysis);
    // Fill form with analyzed data
    if (analysis.json.event) {
      fillForm(analysis.json.event, tab.url);

document.getElementById('analyze-btn').disabled = false;
      document.getElementById('event-form').classList.remove('hidden');
      statusDiv.innerHTML = '<span class="success">Event detected! Please review and edit as needed.</span>';
    } else {
      statusDiv.innerHTML = '<span class="error">No event found on this page. Try another page!</span>';
    }

  } catch (error) {
    console.error("Analysis failed:", error);
    statusDiv.innerHTML = `<span class="error">Failed to analyze page: ${error.message}</span>`;
  } finally {
    loading.classList.add('hidden');
  }
}

function fillForm(eventData, url) {
  const form = document.getElementById('form');

  form.elements['title'].value = eventData.title || '';
  form.elements['information'].value = eventData.information || '';
  form.elements['caption'].value = eventData.caption || '';
  form.elements['deadline'].value = eventData.deadline || '';
  form.elements['image_url'].value = eventData.image_url || '';
  form.elements['url_source'].value = url;
  form.elements['eligibility'].value = eventData.eligibility || '';
  form.elements['open_to_all'].checked = eventData.open_to_all || false;
  form.elements['slug'].value = eventData.slug || '';

  // Pre-check zones
  const selectedZones = [];
  Array.from(document.querySelectorAll('input[name="zones"]')).forEach(cb => {
    if (eventData.zone?.includes(cb.dataset.label)) {
      cb.checked = true;
      selectedZones.push({ name: cb.dataset.label, id: cb.value });
    } else {
      cb.checked = false;
    }
  });

  // Pre-check types
  const selectedTypes = [];
  Array.from(document.querySelectorAll('input[name="types"]')).forEach(cb => {
    if (eventData.type?.includes(cb.dataset.label)) {
      cb.checked = true;
      selectedTypes.push({ name: cb.dataset.label, id: cb.value });
    } else {
      cb.checked = false;
    }
  });

  // Store in form dataset for reference (optional)
  form.dataset.zone_names = JSON.stringify(selectedZones.map(z => z.name));
  form.dataset.type_names = JSON.stringify(selectedTypes.map(t => t.name));
  form.dataset.zone_ids = JSON.stringify(selectedZones.map(z => z.id));
  form.dataset.type_ids = JSON.stringify(selectedTypes.map(t => t.id));

  // Organisation
  if (eventData.organisation_name) {
    form.elements['organisation'].value = eventData.organisation_name;
  }
}

function resetForm() {
  document.getElementById('form').reset();
  document.getElementById('event-form').classList.add('hidden');
  document.getElementById('status-message').textContent = '';
}

async function handleSubmit(e) {
  e.preventDefault();
  const formData = new FormData(e.target);

    const statusDiv = document.getElementById('status-message');
  statusDiv.textContent = 'Submitting...';



   const slug = formData.get('slug');
  
  // Check if slug exists
  if (slug) {
    statusDiv.textContent = 'Checking slug availability...';
    
    try {
      const slugCheck = await checkSlug(slug);
      if (slugCheck.id) {
        statusDiv.innerHTML = '<span class="error">This slug already exists. Please use a different slug.</span>';
        return; // Stop submission
      }
    } catch (error) {
      console.error("Slug check failed:", error);
      statusDiv.innerHTML = `<span class="error">Failed to verify slug: ${error.message}</span>`;
      return; // Stop submission on error
    }
  }
  // Collect checked names and IDs
  const zones = [];
  const zone_ids = [];
  Array.from(document.querySelectorAll('input[name="zones"]:checked')).forEach(cb => {
    zones.push(cb.dataset.label);
    zone_ids.push(cb.value);
  });

  const types = [];
  const type_ids = [];
  Array.from(document.querySelectorAll('input[name="types"]:checked')).forEach(cb => {
    types.push(cb.dataset.label);
    type_ids.push(cb.value);
  });

  const data = {
    ...Object.fromEntries(formData),
    zones,
    types,
    zone_id: zone_ids,
    type_id: type_ids,
    open_to_all: formData.get('open_to_all') === 'on',
  
  };

  console.log("Submitting:", data);
  try {
    await submitEvent(data);
    document.getElementById('event-form').classList.add('hidden');
    document.getElementById('success-screen').classList.remove('hidden');
    statusDiv.innerHTML = '<span class="success">Event submitted successfully!</span>';
   
    setTimeout(() => {
      document.getElementById('success-screen').classList.add('hidden');
      resetForm();
    }, 2500);
  } catch (error) {
    console.error("Submission failed:", error);
    statusDiv.innerHTML = `<span class="error">Error: ${error.message}</span>`;
  }
}



