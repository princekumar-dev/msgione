import { SUGGESTED_SKILLS } from '../components/SkillTagInput';

function normalizeUrl(rawUrl) {
  if (!rawUrl) return '';
  const cleaned = rawUrl.replace(/[),.;]+$/, '').trim();
  if (/^https?:\/\//i.test(cleaned)) return cleaned;
  return `https://${cleaned}`;
}

function extractUrl(text) {
  const match = text.match(
    /(?:https?:\/\/[^\s<>"{}|\\^`[\]]+|(?:www\.|forms\.gle\/|bit\.ly\/|tinyurl\.com\/|unstop\.com\/|lu\.ma\/)[^\s<>"{}|\\^`[\]]+)/i
  );
  return match ? normalizeUrl(match[0]) : '';
}

function extractDateAndTime(text) {
  const datePatterns = [
    /\b(?:Jan(?:uary)?|Feb(?:ruary)?|Mar(?:ch)?|Apr(?:il)?|May|Jun(?:e)?|Jul(?:y)?|Aug(?:ust)?|Sep(?:tember)?|Oct(?:ober)?|Nov(?:ember)?|Dec(?:ember)?)\s+\d{1,2}(?:st|nd|rd|th)?(?:,?\s*\d{4})?\b/i,
    /\b\d{1,2}(?:st|nd|rd|th)?\s+(?:Jan(?:uary)?|Feb(?:ruary)?|Mar(?:ch)?|Apr(?:il)?|May|Jun(?:e)?|Jul(?:y)?|Aug(?:ust)?|Sep(?:tember)?|Oct(?:ober)?|Nov(?:ember)?|Dec(?:ember)?)(?:,?\s*\d{4})?\b/i,
    /\b\d{1,2}[/-]\d{1,2}[/-]\d{2,4}\b/,
    /\b\d{4}-\d{1,2}-\d{1,2}\b/,
  ];

  let dateMatch = '';
  for (const pattern of datePatterns) {
    const m = text.match(pattern);
    if (m) {
      dateMatch = m[0].replace(/(st|nd|rd|th)\b/gi, '').trim();
      break;
    }
  }

  const timeMatch = text.match(/\b\d{1,2}(?::\d{2})?\s?(?:AM|PM)\b/i);
  const timeStr = timeMatch ? timeMatch[0].toUpperCase().replace(/\s+/g, ' ') : '';

  if (dateMatch) {
    const hasYear = /\b\d{4}\b/.test(dateMatch);
    const candidate = hasYear ? dateMatch : `${dateMatch}, ${new Date().getFullYear()}`;
    const parsed = new Date(candidate);
    if (!Number.isNaN(parsed.getTime())) {
      const formatted = parsed.toLocaleDateString('en-US', {
        month: 'short',
        day: 'numeric',
        year: 'numeric',
      });
      return timeStr ? `${formatted} · ${timeStr}` : formatted;
    }
    return timeStr ? `${dateMatch} · ${timeStr}` : dateMatch;
  }

  return timeStr;
}

function extractVenue(lines) {
  for (const line of lines) {
    const labeled = line.match(/^(?:venue|location|place|where|mode)\s*[:-]\s*(.+)$/i);
    if (labeled && labeled[1].trim().length >= 3) {
      return labeled[1].trim().slice(0, 80);
    }
  }

  const venueKeywords =
    /\b(seminar hall|auditorium|conference hall|main hall|lab\b|block\b|room\b|online|virtual|zoom|google meet|ms teams|remote|campus)\b/i;
  for (const line of lines) {
    if (venueKeywords.test(line) && line.length <= 80) {
      return line.trim();
    }
  }
  return '';
}

function extractSkills(text) {
  const matched = [];
  const lowerText = text.toLowerCase();
  for (const skill of SUGGESTED_SKILLS) {
    const escaped = skill.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const regex = new RegExp(`(?:^|[^a-z0-9])${escaped}(?:$|[^a-z0-9])`, 'i');
    if (regex.test(lowerText)) {
      matched.push(skill);
    }
    if (matched.length >= 6) break;
  }
  return matched;
}

function inferOpportunityType(text) {
  const lower = text.toLowerCase();
  if (/\b(hackathon|competition|contest|challenge|ideathon|coding challenge)\b/.test(lower)) {
    return 'Competition';
  }
  if (/\b(seminar|workshop|symposium|webinar|conference|talk|fest|meetup|bootcamp)\b/.test(lower)) {
    return 'Event';
  }
  if (/\b(research lab|research assistant|lab opening)\b/.test(lower)) {
    return 'Research Lab';
  }
  if (/\b(capstone|project team)\b/.test(lower)) {
    return 'Capstone';
  }
  if (/\b(internship|hiring|job|referral|placement)\b/.test(lower)) {
    return 'Job / Internship';
  }
  return '';
}

export function parsePosterText(rawText) {
  const lines = String(rawText || '')
    .split(/\r?\n/)
    .map((line) => line.replace(/\s+/g, ' ').trim())
    .filter((line) => line.length >= 3);

  const registrationUrl = extractUrl(rawText);
  const eventDate = extractDateAndTime(rawText);
  const venue = extractVenue(lines);
  const skills = extractSkills(rawText);
  const opportunityType = inferOpportunityType(rawText);

  // Pick a clean title line (skip pure URLs, dates, or tiny noise)
  const isNoiseLine = (line) =>
    /^https?:\/\//i.test(line) ||
    /^(?:www\.|forms\.gle|bit\.ly)/i.test(line) ||
    /^\+?\d[\d\s-]{7,}$/.test(line) ||
    line.length < 5;

  const titleLine =
    lines.find((line) => !isNoiseLine(line) && line.length >= 6 && line.length <= 90) ||
    lines[0] ||
    '';

  const descLines = lines.filter(
    (line) => line !== titleLine && !isNoiseLine(line)
  );
  const description = descLines.join('\n').slice(0, 1200);

  return {
    rawText,
    title: titleLine.slice(0, 120),
    description,
    eventDate,
    venue,
    registrationUrl,
    skills,
    opportunityType,
  };
}

export async function extractDetailsFromPoster(imageSource, { onProgress } = {}) {
  const { createWorker } = await import('tesseract.js');
  const worker = await createWorker('eng', 1, {
    logger: (msg) => {
      if (msg?.status === 'recognizing text' && typeof msg.progress === 'number') {
        onProgress?.(Math.round(msg.progress * 100));
      }
    },
  });

  try {
    const { data } = await worker.recognize(imageSource);
    return parsePosterText(data?.text || '');
  } finally {
    await worker.terminate();
  }
}
