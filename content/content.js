// This script analyzes the current page for event information
function extractPageContent() {
  const content = {
    title: document.title,
    url: window.location.href,
    text: document.body.innerText,
    // Extract common event elements
    dates: extractDates(),
    links: extractLinks(),
    images: extractImages(),
    meta: extractMetadata()
  };
  
  return content;
}

function extractDates() {
  const text = document.body.innerText;
  const datePatterns = [
    /\d{1,2}[\/\-]\d{1,2}[\/\-]\d{2,4}/g,
    /\d{1,2}\s+(Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)[a-z]*\s+\d{2,4}/gi,
    /(Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)[a-z]*\s+\d{1,2},?\s+\d{2,4}/gi
  ];
  
  let dates = [];
  datePatterns.forEach(pattern => {
    const matches = text.match(pattern);
    if (matches) dates.push(...matches);
  });
  
  return [...new Set(dates)];
}

function extractLinks() {
  const links = Array.from(document.querySelectorAll('a[href]'))
    .map(a => ({
      text: a.innerText.trim(),
      href: a.href
    }))
    .filter(link => link.text && link.href.startsWith('http'));
  
  return links.slice(0, 20); // Limit to prevent data overload
}

function extractImages() {
  return Array.from(document.querySelectorAll('img[src]'))
    .map(img => img.src)
    .filter(src => src.startsWith('http'))
    .slice(0, 5);
}

function extractMetadata() {
  const meta = {};
  const metaTags = document.querySelectorAll('meta');
  
  metaTags.forEach(tag => {
    const property = tag.getAttribute('property') || tag.getAttribute('name');
    const content = tag.getAttribute('content');
    
    if (property && content) {
      meta[property] = content;
    }
  });
  
  return meta;
}

// Listen for messages from popup
chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
  if (request.action === "extractContent") {
    const content = extractPageContent();
    sendResponse({ content });
  }
  return true;
});