importScripts('../lib/jszip.min.js');

chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
  if (request.action === 'download_product') {
    handleDownloadProduct(request.url, request.options).then(sendResponse);
    return true; 
  }
  if (request.action === 'download_catalog') {
    handleDownloadCatalog(request.url, request.options).then(sendResponse);
    return true; 
  }
  if (request.action === 'download_page_items') {
    handleDownloadPageItems(request.url, request.handles, request.options).then(sendResponse);
    return true;
  }
  if (request.action === 'download_images') {
    handleDownloadImages(request.url).then(sendResponse);
    return true;
  }
  if (request.action === 'download_brandkit') {
    handleDownloadBrandKit(request.url, request.brandKit).then(sendResponse);
    return true;
  }
  if (request.action === 'shopify_detected') {
    chrome.action.setBadgeText({ text: 'ON', tabId: sender.tab.id });
    chrome.action.setBadgeBackgroundColor({ color: '#008060', tabId: sender.tab.id });
  }
});

function cleanProductData(product, settings) {
  let bodyHtml = product.body_html || "";
  if (settings.stripHtml) {
    bodyHtml = bodyHtml.replace(/<[^>]*>?/gm, "").trim();
  }

  let obj = {
    Title: product.title || "",
    Handle: product.handle || "",
    Vendor: product.vendor || "",
    Type: product.product_type || "",
    Tags: product.tags ? (Array.isArray(product.tags) ? product.tags.join(", ") : String(product.tags)) : "",
    Options: product.options ? product.options.map(o => o.name).join(' / ') : "",
    Variants: product.variants ? product.variants.map(v => `${v.title} - $${v.price}`).join(" | ") : "",
    Images: product.images ? product.images.map(i => i.src).join(" | ") : "",
    Body_HTML: bodyHtml
  };
  
  if (settings.excludeBody) {
    delete obj.Body_HTML;
  }
  return obj;
}

function jsonToCsv(jsonArray) {
  if (!jsonArray || !jsonArray.length) return "";
  const keys = Object.keys(jsonArray[0]);
  const csvRows = [];
  csvRows.push(keys.join(',')); 
  
  for (const row of jsonArray) {
    const values = keys.map(k => {
      let val = row[k];
      if (val === null || val === undefined) val = "";
      let str = String(val);
      str = str.replace(/"/g, '""'); 
      if (str.search(/("|,|\n)/g) >= 0) { 
        str = `"${str}"`;
      }
      return str;
    });
    csvRows.push(values.join(','));
  }
  return csvRows.join('\n');
}

async function formatDataAndDownload(dataObj, baseName, options) {
  const p = new Promise(resolve => {
    chrome.storage.sync.get({ stripHtml: false, excludeBody: false, filenameStyle: 'store' }, resolve);
  });
  const settings = await p;

  let finalData, ext, mime;
  let items = dataObj.products || [dataObj.product];

  if (options.mode === 'clean') {
    items = items.map(i => cleanProductData(i, settings));
  } else {
    // Stringify inner objects for raw CSV
    if (options.format === 'csv') {
       items = items.map(item => {
          let flat = {};
          for (let k in item) {
             flat[k] = typeof item[k] === 'object' ? JSON.stringify(item[k]) : item[k];
          }
          return flat;
       });
    }
  }

  if (options.format === 'csv') {
    const csvStr = jsonToCsv(items);
    finalData = '\uFEFF' + csvStr;
    ext = 'csv'; mime = 'text/csv';
  } else {
    let wrapData = options.mode === 'clean' ? { items } : dataObj;
    finalData = JSON.stringify(wrapData, null, 2);
    ext = 'json'; mime = 'application/json';
  }

  let finalFilename = `${baseName}.${ext}`;
  if (settings.filenameStyle === 'date') {
     const d = new Date();
     const dateStr = d.getFullYear() + String(d.getMonth()+1).padStart(2,'0') + String(d.getDate()).padStart(2,'0');
     finalFilename = `${dateStr}_${baseName}.${ext}`;
  }

  const dataUri = `data:${mime};charset=utf-8,${encodeURIComponent(finalData)}`;
  chrome.downloads.download({ url: dataUri, filename: finalFilename, saveAs: true });
}

async function handleDownloadProduct(pageUrl, options) {
  try {
    const urlObj = new URL(pageUrl);
    const cleanUrl = urlObj.origin + urlObj.pathname + '.json';
    const res = await fetch(cleanUrl);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data = await res.json();
    if (!data || !data.product) throw new Error("Invalid Shopify product JSON");
    
    const handle = urlObj.pathname.split('/').pop();
    await formatDataAndDownload(data, `shopify_product_${handle}`, options);
    return { success: true };
  } catch(e) { return { success: false, error: e.message }; }
}

async function handleDownloadCatalog(pageUrl, options) {
  try {
    const urlObj = new URL(pageUrl);
    let allProducts = [];
    
    if (options.limit === 'all') {
       let page = 1;
       while(true) {
          const catalogUrl = `${urlObj.origin}/products.json?limit=250&page=${page}`;
          const res = await fetch(catalogUrl);
          if(!res.ok) break; 
          const chunk = await res.json();
          if(!chunk || !chunk.products || chunk.products.length === 0) break;
          allProducts = allProducts.concat(chunk.products);
          page++;
          if (page > 50) break; 
       }
    } else {
       const fetchLimit = options.limit === 'all' ? 250 : parseInt(options.limit) || 50;
       const catalogUrl = `${urlObj.origin}/products.json?limit=${fetchLimit}`;
       const res = await fetch(catalogUrl);
       if(!res.ok) throw new Error("HTTP Status " + res.status);
       const data = await res.json();
       if(data && data.products) allProducts = data.products;
    }

    if (allProducts.length === 0) throw new Error("Catalog is empty or blocked.");

    await formatDataAndDownload({ products: allProducts }, `shopify_catalog_${urlObj.hostname}`, options);
    return { success: true };
  } catch(e) { return { success: false, error: e.message }; }
}

async function handleDownloadPageItems(pageUrl, handles, options) {
  try {
    const urlObj = new URL(pageUrl);
    let allProducts = [];
    
    const chunkArray = (arr, size) => Array.from({ length: Math.ceil(arr.length / size) }, (v, i) => arr.slice(i * size, i * size + size));
    const chunks = chunkArray(handles, 10); // Batch fetches 10 at a time for performance/scaling
    
    for (const chunk of chunks) {
       const promises = chunk.map(handle => {
          return fetch(`${urlObj.origin}/products/${handle}.json`).then(res => res.ok ? res.json() : null);
       });
       const results = await Promise.all(promises);
       for (const data of results) {
          if (data && data.product) {
             allProducts.push(data.product);
          }
       }
    }

    if (allProducts.length === 0) throw new Error("Could not extract any valid products on this page.");

    const pathArray = urlObj.pathname.split('/').filter(p=>p);
    const collectionName = pathArray.length > 0 ? pathArray[pathArray.length-1] : 'page';
    
    await formatDataAndDownload({ products: allProducts }, `shopify_${collectionName}_items`, options);
    return { success: true };
  } catch(e) { return { success: false, error: e.message }; }
}

async function handleDownloadImages(pageUrl) {
  try {
    const urlObj = new URL(pageUrl);
    const cleanUrl = urlObj.origin + urlObj.pathname + '.json';
    const res = await fetch(cleanUrl);
    if (!res.ok) throw new Error("HTTP Error");
    const data = await res.json();
    if (!data.product || !data.product.images || data.product.images.length === 0) {
      throw new Error("No images on this product");
    }

    const zip = new JSZip();
    const handle = urlObj.pathname.split('/').pop();

    for (let i = 0; i < data.product.images.length; i++) {
       const imgUrl = data.product.images[i].src.split('?')[0]; 
       const ext = imgUrl.split('.').pop() || 'jpg';
       const imgRes = await fetch(imgUrl);
       const arrBuf = await imgRes.arrayBuffer();
       zip.file(`${handle}_img_${i+1}.${ext}`, arrBuf);
    }

    const base64Zip = await zip.generateAsync({type:"base64"});
    const dataUri = "data:application/zip;base64," + base64Zip;
    
    chrome.downloads.download({
      url: dataUri, filename: `${handle}_images.zip`, saveAs: true
    });
    return { success: true };
  } catch(e) { return { success: false, error: e.message }; }
}

async function handleDownloadBrandKit(pageUrl, brandKit) {
  try {
    const urlObj = new URL(pageUrl);
    const zip = new JSZip();
    
    zip.file("brand_report.json", JSON.stringify({
      store: urlObj.hostname,
      themeName: brandKit.themeName,
      primaryColor: brandKit.primaryColor,
      socialLinks: brandKit.socials
    }, null, 2));

    if (brandKit.logoUrl) {
      try {
        const res = await fetch(brandKit.logoUrl.split('?')[0]);
        const buf = await res.arrayBuffer();
        const ext = brandKit.logoUrl.includes('png') ? 'png' : 'jpg';
        zip.file(`logo.${ext}`, buf);
      } catch(e) {}
    }

    if (brandKit.faviconUrl) {
      try {
        const res = await fetch(brandKit.faviconUrl.split('?')[0]);
        const buf = await res.arrayBuffer();
        zip.file(`favicon.png`, buf);
      } catch(e) {}
    }

    const base64Zip = await zip.generateAsync({type:"base64"});
    const dataUri = "data:application/zip;base64," + base64Zip;
    
    chrome.downloads.download({
      url: dataUri, filename: `brand_kit_${urlObj.hostname}.zip`, saveAs: true
    });
    return { success: true };
  } catch(e) { return { success: false, error: e.message }; }
}

chrome.tabs.onUpdated.addListener((tabId, changeInfo, tab) => {
  if (changeInfo.status === 'complete' && tab.url && tab.url.startsWith('http')) {
    chrome.permissions.contains({ origins: ['<all_urls>'] }, (hasPerms) => {
      if (hasPerms) {
        chrome.scripting.executeScript({
          target: { tabId: tabId },
          func: () => {
             if (window.Shopify !== undefined || document.querySelector('script[src*="cdn.shopify.com"]') !== null) {
               chrome.runtime.sendMessage({ action: 'shopify_detected' });
             }
          }
        }).catch(() => {});
      }
    });
  }
});
