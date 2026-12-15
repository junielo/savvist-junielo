export function cleanAgentResponse(text: string): string {
  if (!text || typeof text !== 'string') {
    return '';
  }

  let cleaned = text.trim();

  // Ensure space after punctuation if missing (e.g. "?You" -> "? You", ")By" -> ") By")
  cleaned = cleaned.replace(/([?!)])([A-Za-z])/g, (match, p1, p2) => `${p1} ${p2}`);

  // Layer A - Verbatim Whole-Text Repetition ("X + X") or glued with punctuation (? or ) or .
  const gluedHalfMatch = cleaned.match(/^([\s\S]{5,})([?)]|\.\s*)([\s\S]{5,})$/);
  if (gluedHalfMatch) {
    const part1 = gluedHalfMatch[1].trim();
    const part2 = gluedHalfMatch[3].trim();
    if (part1.toLowerCase() === part2.toLowerCase()) {
      cleaned = part1;
    }
  }

  const len = cleaned.length;
  if (len > 10) {
    const half = Math.floor(len / 2);
    for (let offset = -5; offset <= 5; offset++) {
      const splitPoint = half + offset;
      if (splitPoint > 0 && splitPoint < len) {
        const firstHalf = cleaned.slice(0, splitPoint).trim();
        const secondHalf = cleaned.slice(splitPoint).trim();
        if (firstHalf.length > 5 && (firstHalf === secondHalf || firstHalf.toLowerCase() === secondHalf.toLowerCase())) {
          cleaned = firstHalf;
          break;
        }
      }
    }
  }

  // Layer C - Repeated Markdown Tables / Structured Blocks
  const tableBlockRegex = /(\|[^\n]+\|\n\s*\|[\s\-:|]+\|(?:\n\|[^\n]+\|)+)/g;
  const tableBlocks = [...cleaned.matchAll(tableBlockRegex)];
  if (tableBlocks.length > 1) {
    const firstTable = tableBlocks[0][0];
    let foundFirst = false;
    cleaned = cleaned.replace(tableBlockRegex, (match) => {
      if (match.trim() === firstTable.trim()) {
        if (!foundFirst) {
          foundFirst = true;
          return match;
        }
        return '';
      }
      return match;
    });
  }

  // Layer B & D - Paragraph and Sentence Deduplication with normalized comparison
  const normalize = (s: string) => s.replace(/\s+/g, ' ').trim().toLowerCase();

  const paragraphs = cleaned.split(/\n\s*\n/).map(p => {
    const rawSentences = p.split(/(?<=[.?!])\s+/);
    const sentences = rawSentences.length > 1 ? rawSentences : [p];
    const uniqueSentences: string[] = [];
    for (const s of sentences) {
      const trimmedS = s.trim();
      if (!trimmedS) continue;
      if (uniqueSentences.length === 0 || normalize(uniqueSentences[uniqueSentences.length - 1]) !== normalize(trimmedS)) {
        uniqueSentences.push(trimmedS);
      }
    }
    return uniqueSentences.join(' ');
  });

  const uniqueParagraphs: string[] = [];
  for (const para of paragraphs) {
    const trimmedP = para.trim();
    if (!trimmedP) continue;
    const lastPara = uniqueParagraphs[uniqueParagraphs.length - 1];
    if (!lastPara || normalize(lastPara) !== normalize(trimmedP)) {
      if (lastPara && trimmedP.length > 20 && lastPara.length > 20 && normalize(trimmedP).includes(normalize(lastPara))) {
        continue;
      }
      uniqueParagraphs.push(trimmedP);
    }
  }

  return uniqueParagraphs.join('\n\n').trim();
}
