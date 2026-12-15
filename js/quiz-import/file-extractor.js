// js/quiz-import/file-extractor.js
// Đọc nội dung văn bản & bảng biểu từ .docx, .pdf, .md, .txt, .csv

if (window.pdfjsLib && !pdfjsLib.GlobalWorkerOptions.workerSrc) {
  pdfjsLib.GlobalWorkerOptions.workerSrc =
    'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js';
}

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
    if (!window.mammoth) {
      throw new Error('Thiếu thư viện Mammoth.js để đọc file Word (.docx).');
    }
    const arrayBuffer = await file.arrayBuffer();
    try {
      const htmlRes = await window.mammoth.convertToHtml({ arrayBuffer });
      const structured = htmlToStructuredLines(htmlRes.value);
      if (structured.trim()) return structured;
    } catch (_) {
      // Fallback sang extractRawText nếu convertToHtml gặp lỗi
    }
    const rawRes = await window.mammoth.extractRawText({ arrayBuffer });
    return String(rawRes.value || '');
  }

  if (name.endsWith('.pdf')) {
    if (!window.pdfjsLib) {
      throw new Error('Thiếu thư viện PDF.js để đọc file PDF.');
    }
    const arrayBuffer = await file.arrayBuffer();
    const pdf = await window.pdfjsLib.getDocument({ data: arrayBuffer }).promise;
    const pages = [];
    for (let i = 1; i <= pdf.numPages; i++) {
      const page = await pdf.getPage(i);
      const content = await page.getTextContent();
      let pageText = '';
      let lastY = null;
      for (const item of content.items) {
        const y = Array.isArray(item.transform) ? Math.round(item.transform[5]) : null;
        if (lastY !== null && y !== null && Math.abs(y - lastY) > 4) {
          pageText += '\n';
        } else if (pageText && !pageText.endsWith('\n') && !pageText.endsWith(' ')) {
          pageText += ' ';
        }
        pageText += item.str;
        lastY = y;
      }
      pages.push(pageText);
    }
    return pages.join('\n');
  }

  if (name.endsWith('.doc')) {
    throw new Error('Định dạng .doc cũ chưa hỗ trợ trực tiếp. Hãy lưu lại thành .docx hoặc .txt rồi thả vào nhé!');
  }

  return await file.text();
}
