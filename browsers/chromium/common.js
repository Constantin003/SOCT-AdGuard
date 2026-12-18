const api = globalThis.browser || chrome;
const HOST = 'com.soct.adguard';
const defaults = {enabled:true, cosmetic:true, cinema:true, smart:true, autoFilters:true, customFeedUrl:"https://raw.githubusercontent.com/Constantin003/SOCT-AdGuard/main/filters/domains.txt", sites:[], extra:[]};
