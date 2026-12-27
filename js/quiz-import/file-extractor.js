// js/quiz-import/file-extractor.js
// Đọc nội dung văn bản & bảng biểu từ .docx, .pdf, .md, .txt, .csv

import { loadMammoth, loadPdfJs, pdfItemsToLines, stripPdfChrome } from '../file-libs.js';

function htmlToStructuredLines(html) {
  const container = document.createElement('div');
  container.innerHTML = html || '';
  const outputLines = [];

  const walkNode = (node) => {
    if (!node) return;
    if (node.nodeType === Node.TEXT_NODE) {
      const txt = node.textContent.replace(/\s+/g, ' ').trim();
      if (txt) outputLines.push(txt);
      return;
    }
    if (node.nodeType !== Node.ELEMENT_NODE) return;

    const tag = node.tagName.toLowerCase();
    if (tag === 'table') {
      const rows = node.querySelectorAll('tr');
      rows.forEach((tr) => {
        const cells = [...tr.querySelectorAll('th, td')].map((td) =>
          td.textContent.replace(/\s+/g, ' ').trim()
        );
        if (cells.some(Boolean)) {
          outputLines.push(cells.join(' | '));
        }
      });
      return;
    }

    if (['p', 'li', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'div', 'blockquote'].includes(tag)) {
      if (node.querySelector('table')) {
        [...node.childNodes].forEach(walkNode);
      } else {
        const txt = node.textContent.replace(/\s+/g, ' ').trim();
        if (txt) outputLines.push(txt);
      }
      return;
    }

    [...node.childNodes].forEach(walkNode);
  };

  [...container.childNodes].forEach(walkNode);
  return outputLines.join('\n');
}

export async function extractTextFromFile(file) {
  if (!file) throw new Error('Chưa chọn file nào.');
  const name = String(file.name || '').toLowerCase();

  if (name.endsWith('.docx')) {
    const mammoth = await loadMammoth();
    const arrayBuffer = await file.arrayBuffer();
    try {
      const htmlRes = await mammoth.convertToHtml({ arrayBuffer });
      const structured = htmlToStructuredLines(htmlRes.value);
      if (structured.trim()) return structured;
    } catch (_) {
      // Fallback sang extractRawText nếu convertToHtml gặp lỗi
    }
    const rawRes = await mammoth.extractRawText({ arrayBuffer });
    return String(rawRes.value || '');
  }

  if (name.endsWith('.pdf')) {
    const pdfjsLib = await loadPdfJs();
    const pdf = await pdfjsLib.getDocument({ data: await file.arrayBuffer() }).promise;
    const pages = [];
    for (let i = 1; i <= pdf.numPages; i++) {
      const page = await pdf.getPage(i);
      const content = await page.getTextContent();
      pages.push(pdfItemsToLines(content.items, page.getViewport({ scale: 1 }).width));
    }
    return stripPdfChrome(pages).map((l) => l.join('\n')).join('\n');
  }

  if (name.endsWith('.doc')) {
    throw new Error('Định dạng .doc cũ chưa hỗ trợ trực tiếp. Hãy lưu lại thành .docx hoặc .txt rồi thả vào nhé!');
  }

  return await file.text();
}
