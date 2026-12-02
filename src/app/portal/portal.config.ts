/*
 * Copyright (c) 2026 IANEL Technologies. All rights reserved.
 * FLOWIQ: internal product of IANEL Technologies.
 */
// Where the app finds flowiq-backend: localhost while developing, the Render service once deployed.
// With a custom domain for the backend, put it here (and add the web app's address to CORS_ORIGINS on Render).
const LOCAL_API = 'http://localhost:8095';
const PRODUCTION_API = 'https://flowiq-backend-5fy4.onrender.com';

const isLocal = ['localhost', '127.0.0.1'].includes(window.location.hostname);

export const API_BASE = isLocal ? LOCAL_API : PRODUCTION_API;
