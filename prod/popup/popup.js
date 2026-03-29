document.addEventListener('DOMContentLoaded', async () => {
  const statusBadge = document.getElementById('statusBadge');
  const dashboardCard = document.getElementById('dashboardCard');
  const storeCurrency = document.getElementById('storeCurrency');
  const storeTheme = document.getElementById('storeTheme');
  const productPreview = document.getElementById('productPreview');
  const previewImg = document.getElementById('previewImg');
  const previewTitle = document.getElementById('previewTitle');
  const previewPrice = document.getElementById('previewPrice');
  const previewVariants = document.getElementById('previewVariants');
  
  const btnProduct = document.getElementById('btnProduct');
  const btnImages = document.getElementById('btnImages');
  const btnCatalog = document.getElementById('btnCatalog');
  const btnBrandKit = document.getElementById('btnBrandKit');
  const openSettings = document.getElementById('openSettings');
  
  const productDesc = document.getElementById('productDesc');
  const catalogDesc = document.getElementById('catalogDesc');
  const catalogLimit = document.getElementById('catalogLimit');
  const formatSelect = document.getElementById('formatSelect');
  const dataModeSelect = document.getElementById('dataModeSelect');
  const autoDetectToggle = document.getElementById('autoDetectToggle');

  openSettings.onclick = () => chrome.runtime.openOptionsPage();

  const hasHostPerms = await chrome.permissions.contains({ origins: ['<all_urls>'] });
  autoDetectToggle.checked = hasHostPerms;

  autoDetectToggle.addEventListener('change', async (e) => {
    e.preventDefault();
    if (e.target.checked) {
      const granted = await chrome.permissions.request({ origins: ['<all_urls>'] });
      e.target.checked = granted;
    } else {
      const removed = await chrome.permissions.remove({ origins: ['<all_urls>'] });
      e.target.checked = !removed;
    }
  });

  const getOptions = () => ({
    format: formatSelect.value,
    mode: dataModeSelect.value,
    limit: catalogLimit.value
  });

  chrome.tabs.query({ active: true, currentWindow: true }, async (tabs) => {
    const tab = tabs[0];
    if (!tab || !tab.url.startsWith('http')) {
       statusBadge.textContent = 'Not Supported';
       statusBadge.className = 'status-badge none';
       return;
    }

    chrome.scripting.executeScript({
      target: { tabId: tab.id },
      world: 'MAIN', 
      func: () => {
        try {
          const isShopify = window.Shopify !== undefined || document.querySelector('script[src*="cdn.shopify.com"]') !== null;
          const isProduct = window.location.pathname.includes('/products/') && window.location.pathname.split('/').pop().length > 0;
          let themeName = null;
          let currency = null;
          if (window.Shopify && window.Shopify.theme && window.Shopify.theme.name) {
             themeName = window.Shopify.theme.name;
          }
          if (window.Shopify && window.Shopify.currency && window.Shopify.currency.active) {
             currency = window.Shopify.currency.active;
          }
          
          let logoUrl = null, faviconUrl = null, primaryColor = null, socials = [];
          try {
            const logoImg = document.querySelector('.logo img, header img, [itemprop="logo"]');
            if (logoImg) logoUrl = logoImg.src;
            const favLink = document.querySelector('link[rel="shortcut icon"], link[rel="icon"]');
            if (favLink) faviconUrl = favLink.href;
            const btn = document.querySelector('.btn, button[type="submit"]');
            if (btn) primaryColor = window.getComputedStyle(btn).backgroundColor;
            
            const links = document.querySelectorAll('a[href*="instagram.com"], a[href*="facebook.com"], a[href*="tiktok.com"], a[href*="twitter.com"]');
            links.forEach(l => { if (!socials.includes(l.href)) socials.push(l.href); });
          } catch(e){}

          // New V4 Handle Extraction
          let pageHandles = [];
          const productLinks = document.querySelectorAll('a[href*="/products/"]');
          productLinks.forEach(a => {
             const parts = a.pathname.split('/');
             const idx = parts.indexOf('products');
             if(idx >= 0 && parts.length > idx + 1) {
                const handle = parts[idx+1];
                if (handle && handle.length > 0 && !pageHandles.includes(handle)) {
                   pageHandles.push(handle);
                }
             }
          });

          return {
            isShopify: !!isShopify,
            isProduct: !!isProduct,
            hostname: window.location.hostname,
            themeName: themeName,
            currency: currency,
            pathname: window.location.pathname,
            brandKit: { logoUrl, faviconUrl, primaryColor, socials, themeName },
            pageHandles: pageHandles
          };
        } catch(e) { return null; }
      }
    }, (results) => {
      if (chrome.runtime.lastError || !results || !results[0] || !results[0].result) {
        statusBadge.textContent = 'No Store Found';
        statusBadge.className = 'status-badge none';
        return;
      }
      
      const { isShopify, isProduct, hostname, themeName, currency, pathname, brandKit, pageHandles } = results[0].result;
      
      if (isShopify) {
        statusBadge.textContent = 'Shopify Active';
        statusBadge.className = 'status-badge detected';
        statusBadge.style.marginBottom = '6px';
        
        dashboardCard.style.display = 'block';
        storeTheme.textContent = themeName ? themeName : 'Custom/Hidden';
        storeCurrency.textContent = currency ? currency : 'N/A';
        
        const pageOpt = document.getElementById('pageOption');
        if (pageHandles && pageHandles.length > 0) {
           pageOpt.textContent = `Visible on Page (${pageHandles.length} items)`;
           if (!isProduct) catalogLimit.value = 'page';
        } else {
           pageOpt.disabled = true;
           pageOpt.textContent = `Visible on Page (0 items)`;
        }

        btnCatalog.disabled = false;
        btnBrandKit.disabled = false;
        catalogDesc.textContent = `Ready to extract from ${hostname}.`;
        
        btnCatalog.onclick = () => {
          btnCatalog.disabled = true;
          const originalText = btnCatalog.innerHTML;
          btnCatalog.textContent = '...';
          const activeLimit = catalogLimit.value;
          const action = activeLimit === 'page' ? 'download_page_items' : 'download_catalog';
          const payload = { action, url: tab.url, options: getOptions() };
          if (activeLimit === 'page') payload.handles = pageHandles;

          chrome.runtime.sendMessage(payload, (res) => {
            btnCatalog.innerHTML = originalText;
            if(res && !res.success) catalogDesc.innerHTML = `<span class="error-text">Failed: ${res.error}</span>`;
            else { btnCatalog.disabled = false; catalogDesc.textContent = `Downloaded!`; }
          });
        };

        btnBrandKit.onclick = () => {
          btnBrandKit.disabled = true;
          const originalText = btnBrandKit.innerHTML;
          btnBrandKit.textContent = '...';
          chrome.runtime.sendMessage({ action: "download_brandkit", url: tab.url, brandKit }, (res) => {
            btnBrandKit.innerHTML = originalText;
            if(res && !res.success) catalogDesc.innerHTML = `<span class="error-text">Kit Failed: ${res.error}</span>`;
            else { btnBrandKit.disabled = false; catalogDesc.textContent = `Brand Kit Zipped!`; }
          });
        };

        if (isProduct) {
          btnProduct.disabled = false;
          btnImages.disabled = false;
          productDesc.style.display = 'none';

          // Silently fetch product preview UI
          const productHandle = pathname.split('/').pop();
          const origin = new URL(tab.url).origin;
          fetch(`${origin}/products/${productHandle}.json`)
             .then(r => r.json())
             .then(data => {
                if (data && data.product) {
                   productPreview.style.display = 'flex';
                   previewTitle.textContent = data.product.title;
                   previewVariants.textContent = `${data.product.variants ? data.product.variants.length : 0} Variants`;
                   let price = data.product.variants && data.product.variants[0] ? data.product.variants[0].price : '0.00';
                   previewPrice.textContent = `${currency || '$'} ${price}`;
                   if (data.product.images && data.product.images[0]) {
                      previewImg.src = data.product.images[0].src;
                   }
                }
             }).catch(()=>{});
          
          btnProduct.onclick = () => {
            btnProduct.disabled = true;
            btnProduct.textContent = 'Wait...';
            chrome.runtime.sendMessage({ action: "download_product", url: tab.url, options: getOptions() }, (res) => {
               btnProduct.textContent = 'Extract Data';
               if(res && !res.success) {
                  productDesc.style.display = 'block';
                  productDesc.innerHTML = `<span class="error-text">Failed: ${res.error}</span>`;
               } else btnProduct.disabled = false;
            });
          };

          btnImages.onclick = () => {
             btnImages.disabled = true;
             const originalText = btnImages.innerHTML;
             btnImages.textContent = '...';
             chrome.runtime.sendMessage({ action: "download_images", url: tab.url }, (res) => {
                btnImages.innerHTML = originalText;
                if(res && !res.success) {
                   productDesc.style.display = 'block';
                   productDesc.innerHTML = `<span class="error-text">Zip Failed: ${res.error}</span>`;
                } else btnImages.disabled = false;
             });
          };
        } else {
          productDesc.textContent = 'Navigate to a product to extract completely.';
        }
      } else {
        statusBadge.textContent = 'No Store Found';
        statusBadge.className = 'status-badge none';
      }
    });
  });
});
