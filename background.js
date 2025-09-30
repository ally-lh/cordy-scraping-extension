
import { 
  checkDuplicate, 
  getMetadata, 
  analyzeContent 
} from './lib/trpc-client.js';

chrome.runtime.onInstalled.addListener(() => {
  console.log("Cordy Extension Installed");
});

// Handle messages from popup/content scripts
chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
  if (request.action === "checkDuplicate") {
    checkDuplicate(request.url)
      .then(sendResponse)
      .catch(error => sendResponse({ error: error.message }));
    return true;
  }
  
  if (request.action === "getMetadata") {
    getMetadata()
      .then(sendResponse)
      .catch(error => sendResponse({ error: error.message }));
    return true;
  }
  
  if (request.action === "analyzeContent") {
    analyzeContent(request.content)
      .then(sendResponse)
      .catch(error => sendResponse({ error: error.message }));
    return true;
  }
});