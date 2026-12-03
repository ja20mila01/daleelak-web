import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, isAbsolute, normalize, relative as relativePath, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

try {
  process.loadEnvFile(fileURLToPath(new URL('./.env', import.meta.url)));
} catch (error) {
  if (error.code !== 'ENOENT') throw error;
}
const rapidApiKey = process.env.RAPIDAPI_KEY?.trim() || '';
const root = resolve(fileURLToPath(new URL('.', import.meta.url)));
const types = { '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.js': 'text/javascript; charset=utf-8' };
const server = createServer(async (req, res) => {
  try {
    const requestUrl = new URL(req.url, 'http://localhost');
    const pathname = decodeURIComponent(requestUrl.pathname);
    if (pathname === '/api/jobs') {
      await handleJobsRequest(req, res, requestUrl);
      return;
    }
    const relative = normalize(pathname === '/' ? 'index.html' : pathname.slice(1));
    const file = resolve(root, relative);
    const fromRoot = relativePath(root, file);
    if (fromRoot === '..' || fromRoot.startsWith(`..${sep}`) || isAbsolute(fromRoot)) throw new Error('Invalid path');
    if (fromRoot.split(/[\\/]/).some(part => part.startsWith('.'))) throw new Error('Hidden files are not public assets');
    const body = await readFile(file);
    res.writeHead(200, { 'Content-Type': types[extname(file)] ?? 'application/octet-stream' });
    res.end(body);
  } catch {
    res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('الصفحة غير موجودة');
  }
});

async function handleJobsRequest(req, res, requestUrl) {
  const sendJson = (status, body) => {
    res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
    res.end(JSON.stringify(body));
  };

  if (req.method !== 'GET') {
    res.setHeader('Allow', 'GET');
    sendJson(405, { error: 'method_not_allowed', message: 'طريقة الطلب غير مدعومة.' });
    return;
  }

  const title = (requestUrl.searchParams.get('q') || '').trim().slice(0, 120);
  const city = (requestUrl.searchParams.get('location') || '').trim().slice(0, 80);
  const country = (requestUrl.searchParams.get('country') || 'sa').trim().toLowerCase();
  const specialty = (requestUrl.searchParams.get('specialty') || 'all').trim().toLowerCase();
  const experience = (requestUrl.searchParams.get('experience') || '').trim().toLowerCase();
  const datePosted = (requestUrl.searchParams.get('date_posted') || 'month').trim().toLowerCase();
  const employmentType = (requestUrl.searchParams.get('employment_type') || 'all').trim().toUpperCase();
  const supportedCountries = new Set(['sa', 'ae', 'kw', 'qa', 'bh', 'om']);
  const specialties = {
    all: '', administrative: 'administrative', technology: 'information technology software',
    health: 'healthcare medical', finance: 'accounting finance', marketing_sales: 'marketing sales',
    customer_service: 'customer service support', education: 'education teaching',
    human_resources: 'human resources', other: 'jobs',
  };
  if ((title && title.length < 2) || (!title && (!Object.hasOwn(specialties, specialty) || !specialties[specialty]))) {
    sendJson(400, { error: 'query_required', message: 'أدخل مسمى وظيفياً أو اختر تخصصاً للبحث.' });
    return;
  }
  if (!Object.hasOwn(specialties, specialty)) {
    sendJson(400, { error: 'unsupported_specialty', message: 'اختر تخصصاً من القائمة.' });
    return;
  }
  if (experience && experience !== 'no_experience') {
    sendJson(400, { error: 'unsupported_experience_filter', message: 'مرشح الخبرة غير صالح.' });
    return;
  }
  if (!new Set(['all', 'today', '3days', 'week', 'month']).has(datePosted)) {
    sendJson(400, { error: 'unsupported_date_filter', message: 'اختر فترة نشر صالحة.' });
    return;
  }
  if (!new Set(['ALL', 'FULLTIME', 'PARTTIME', 'CONTRACTOR', 'INTERN']).has(employmentType)) {
    sendJson(400, { error: 'unsupported_employment_type', message: 'اختر نوع دوام صالحاً.' });
    return;
  }
  if (!supportedCountries.has(country)) {
    sendJson(400, { error: 'unsupported_country', message: 'اختر دولة مدعومة من القائمة.' });
    return;
  }
  if (!rapidApiKey) {
    sendJson(503, { error: 'jobs_not_configured', message: 'خدمة البحث عن الوظائف غير مهيأة حالياً.' });
    return;
  }

  const countryNames = { sa: 'Saudi Arabia', ae: 'United Arab Emirates', kw: 'Kuwait', qa: 'Qatar', bh: 'Bahrain', om: 'Oman' };
  const terms = [title, specialties[specialty]].filter(Boolean).join(' ');
  const location = city ? `${canonicalCityName(city)}, ${countryNames[country]}` : '';
  const searchQuery = location ? `${terms} in ${location}` : `${terms} in ${countryNames[country]}`;
  const params = new URLSearchParams({ query: searchQuery, country, num_pages: '1', date_posted: datePosted });
  if (location) params.set('location', location);
  if (experience === 'no_experience') params.set('job_requirements', 'no_experience');
  if (employmentType !== 'ALL') params.set('employment_types', employmentType);
  let upstream;
  try {
    upstream = await fetch(`https://jsearch.p.rapidapi.com/search-v2?${params}`, {
      method: 'GET',
      headers: {
        'X-RapidAPI-Key': rapidApiKey,
        'X-RapidAPI-Host': 'jsearch.p.rapidapi.com',
      },
      signal: AbortSignal.timeout(20000),
    });
  } catch (error) {
    const timedOut = error?.name === 'TimeoutError' || error?.name === 'AbortError';
    sendJson(timedOut ? 504 : 502, {
      error: timedOut ? 'jobs_upstream_timeout' : 'jobs_upstream_unavailable',
      message: timedOut ? 'تأخر مصدر الوظائف في الاستجابة. حاول مرة أخرى.' : 'تعذر الاتصال بمصدر الوظائف حالياً.',
    });
    return;
  }

  const payload = await upstream.json().catch(() => null);
  if (!upstream.ok || payload?.status === 'ERROR') {
    if (upstream.status === 429 || payload?.error?.code === 429) {
      sendJson(429, { error: 'jobs_rate_limited', message: 'تم بلوغ حد الطلبات لدى مصدر الوظائف. حاول لاحقاً.' });
    } else if (upstream.status === 401 || upstream.status === 403) {
      sendJson(502, { error: 'jobs_provider_authorization', message: 'تعذر اعتماد اتصال مصدر الوظائف؛ راجع إعداد المفتاح واشتراك API.' });
    } else if (upstream.status >= 500) {
      sendJson(502, { error: 'jobs_provider_error', message: 'مصدر الوظائف يواجه مشكلة مؤقتة. حاول لاحقاً.' });
    } else {
      sendJson(502, { error: 'jobs_provider_error', message: 'رفض مصدر الوظائف الطلب. راجع إعداد البحث أو اتصال API.' });
    }
    return;
  }

  const data = Array.isArray(payload?.data?.jobs) ? payload.data.jobs : Array.isArray(payload?.data) ? payload.data : [];
  const locationFilteredData = data.filter(job => matchesRequestedCountry(job, country) && (!city || matchesRequestedCity(job, city)));
  const jobs = locationFilteredData.map(job => {
    const applyUrl = safeHttpsUrl(job?.job_apply_link);
    const structuredLocation = [job?.job_city, job?.job_state, job?.job_country].filter(Boolean).join('، ');
    const location = structuredLocation || String(job?.job_location || '').replace(/\s*[•·]\s*(?:via|عبر)\s*.+$/i, '').trim();
    return {
      title: String(job?.job_title || '').trim(),
      company: String(job?.employer_name || '').trim(),
      location: job?.job_is_remote ? `${location ? `${location} · ` : ''}عن بُعد` : location,
      publishedAt: job?.job_posted_at_datetime_utc || job?.job_posted_at || null,
      applyUrl,
      publisher: String(job?.job_publisher || '').trim(),
      description: String(job?.job_description || '').trim().slice(0, 8000),
      employmentType: Array.isArray(job?.job_employment_type) ? job.job_employment_type.join('، ') : String(job?.job_employment_type || '').trim(),
      experienceLevel: String(job?.job_required_experience?.experience_level || '').trim(),
      requiredExperienceMonths: typeof job?.job_required_experience?.required_experience_in_months === 'number' ? job.job_required_experience.required_experience_in_months : null,
      remote: Boolean(job?.job_is_remote),
    };
  }).filter(job => job.title);

  sendJson(200, { jobs, total: jobs.length });
}

function safeHttpsUrl(value) {
  if (!value) return null;
  try {
    const url = new URL(value);
    return url.protocol === 'https:' ? url.href : null;
  } catch {
    return null;
  }
}

function normalizeLocation(value) {
  return String(value || '').normalize('NFKD').replace(/[\u064B-\u065F\u0670]/g, '').toLocaleLowerCase('ar').replace(/[^\p{L}\p{N}]+/gu, ' ').trim().replace(/\s+/g, ' ');
}

const saudiCityAliases = [
  { canonical: 'Makkah', aliases: ['مكة', 'مكة المكرمة', 'مكه', 'makkah', 'mecca', 'makkah al mukarramah'] },
  { canonical: 'Jeddah', aliases: ['جدة', 'جده', 'jeddah', 'jiddah'] },
  { canonical: 'Riyadh', aliases: ['الرياض', 'رياض', 'riyadh', 'ar riyadh'] },
  { canonical: 'Dammam', aliases: ['الدمام', 'دمام', 'dammam'] },
  { canonical: 'Al Khobar', aliases: ['الخبر', 'خبر', 'al khobar', 'khobar', 'alkhobar'] },
  { canonical: 'Madinah', aliases: ['المدينة المنورة', 'المدينة', 'المدينه', 'madinah', 'medina'] },
  { canonical: 'Taif', aliases: ['الطائف', 'طائف', 'taif', 'at taif'] },
  { canonical: 'Abha', aliases: ['أبها', 'ابها', 'abha'] },
  { canonical: 'Tabuk', aliases: ['تبوك', 'tabuk'] },
  { canonical: 'Buraydah', aliases: ['بريدة', 'buraydah', 'buraidah'] },
  { canonical: 'Hail', aliases: ['حائل', 'حايل', 'hail'] },
  { canonical: 'Jubail', aliases: ['الجبيل', 'جبيل', 'jubail', 'al jubail'] },
  { canonical: 'Yanbu', aliases: ['ينبع', 'yanbu'] },
  { canonical: 'Najran', aliases: ['نجران', 'najran'] },
];

function canonicalCityName(requestedCity) {
  const city = normalizeLocation(requestedCity);
  const match = saudiCityAliases.find(group => group.aliases.some(alias => {
    const normalizedAlias = normalizeLocation(alias);
    return city === normalizedAlias || city.includes(normalizedAlias);
  }));
  return match?.canonical || requestedCity.trim();
}

function matchesRequestedCity(job, requestedCity) {
  const city = normalizeLocation(requestedCity);
  if (!city) return true;
  const group = saudiCityAliases.find(item => item.aliases.some(alias => {
    const normalizedAlias = normalizeLocation(alias);
    return city === normalizedAlias || city.includes(normalizedAlias);
  }));
  const aliases = group ? group.aliases.map(normalizeLocation) : [city];
  const jobCity = normalizeLocation(job?.job_city);
  const locations = jobCity ? [jobCity] : [job?.job_state, job?.job_location].map(normalizeLocation).filter(Boolean);
  return locations.some(location => aliases.some(alias => location.includes(alias)));
}

function matchesRequestedCountry(job, countryCode) {
  const countryAliases = {
    sa: ['saudi arabia', 'السعودية', 'السعوديه', 'saudi'],
    ae: ['united arab emirates', 'uae', 'الإمارات', 'الامارات'],
    kw: ['kuwait', 'الكويت'], qa: ['qatar', 'قطر'], bh: ['bahrain', 'البحرين'], om: ['oman', 'عمان', 'سلطنة عمان'],
  };
  if (normalizeLocation(job?.job_country) === normalizeLocation(countryCode)) return true;
  const text = normalizeLocation([job?.job_country, job?.job_location].filter(Boolean).join(' '));
  if (!text) return false;
  return countryAliases[countryCode].some(alias => text.includes(normalizeLocation(alias)));
}

const port = Number(process.env.PORT || 3000);
const host = process.env.HOST || '0.0.0.0';
server.listen(port, host, () => {
  console.log(`دليلك يعمل على http://localhost:${port}`);
  console.log(`إعداد RapidAPI: ${rapidApiKey ? 'مهيأ' : 'بانتظار المفتاح'}`);
});
