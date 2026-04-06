/* ============================================================
   app.js – shared logic for both index.html and admin.html
   Uses localStorage to persist submissions (no backend needed)
   ============================================================ */

const STORAGE_KEY = 'formSubmissions';

/* ── STORAGE HELPERS ── */
function getSubmissions() {
  try {
    return JSON.parse(localStorage.getItem(STORAGE_KEY)) || [];
  } catch {
    return [];
  }
}

function saveSubmissions(list) {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(list));
}

function addSubmission(entry) {
  const list = getSubmissions();
  list.unshift(entry);           // newest first
  saveSubmissions(list);
}

function deleteSubmission(id) {
  const list = getSubmissions().filter(s => s.id !== id);
  saveSubmissions(list);
}

function updateStatus(id, status) {
  const list = getSubmissions().map(s => s.id === id ? { ...s, status } : s);
  saveSubmissions(list);
}

/* ── DATE FORMATTER ── */
function fmtDate(iso) {
  return new Date(iso).toLocaleString('en-IN', {
    day: '2-digit', month: 'short', year: 'numeric',
    hour: '2-digit', minute: '2-digit'
  });
}

/* ── GENERATE FILE SIZE STRING ── */
function fmtSize(bytes) {
  if (bytes < 1024)       return bytes + ' B';
  if (bytes < 1048576)    return (bytes / 1024).toFixed(1) + ' KB';
  return (bytes / 1048576).toFixed(1) + ' MB';
}

/* ── UNIQUE ID ── */
function uid() {
  return Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
}

/* ── STATUS BADGE HTML ── */
function statusBadge(status) {
  const map = { pending: 'pending', reviewed: 'reviewed', rejected: 'rejected' };
  return `<span class="status-badge ${map[status] || 'pending'}">${status || 'Pending'}</span>`;
}

/* ==============================================================
   INDEX PAGE logic
   ============================================================== */
function initIndexPage() {
  const downloadBtn  = document.getElementById('downloadBtn');
  const uploadBtn    = document.getElementById('uploadBtn');
  const fileInput    = document.getElementById('fileInput');
  const feedback     = document.getElementById('uploadFeedback');
  const tableBody    = document.getElementById('submissionBody');
  const countBadge   = document.getElementById('countBadge');

  if (!downloadBtn) return;   // not on index page

  /* ── DOWNLOAD: generate a minimal PDF-like blob (simple text PDF) ── */
  downloadBtn.addEventListener('click', () => {
    const pdfContent = `%PDF-1.4
1 0 obj << /Type /Catalog /Pages 2 0 R >> endobj
2 0 obj << /Type /Pages /Kids [3 0 R] /Count 1 >> endobj
3 0 obj << /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842]
  /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >> endobj
4 0 obj << /Length 420 >>
stream
BT
/F1 18 Tf
50 780 Td
(APPLICATION FORM) Tj
/F1 11 Tf
0 -40 Td
(Full Name: ................................................) Tj
0 -30 Td
(Date of Birth: ..............................................) Tj
0 -30 Td
(Email Address: ..............................................) Tj
0 -30 Td
(Phone Number: ..............................................) Tj
0 -30 Td
(Address: ....................................................) Tj
0 -30 Td
(City / State / ZIP: .........................................) Tj
0 -30 Td
(Purpose of Application: .....................................) Tj
0 -30 Td
(Additional Notes: ...........................................) Tj
0 -50 Td
(Signature: ..........................  Date: ..................) Tj
ET
endstream
endobj
5 0 obj << /Type /Font /Subtype /Type1 /BaseFont /Helvetica >> endobj
xref
0 6
trailer << /Size 6 /Root 1 0 R >>
startxref
0
%%EOF`;

    const blob = new Blob([pdfContent], { type: 'application/pdf' });
    const url  = URL.createObjectURL(blob);
    const a    = document.createElement('a');
    a.href     = url;
    a.download = 'application_form.pdf';
    a.click();
    URL.revokeObjectURL(url);
  });

  /* ── UPLOAD BUTTON triggers hidden file input ── */
  uploadBtn.addEventListener('click', () => fileInput.click());

  fileInput.addEventListener('change', (e) => {
    const file = e.target.files[0];
    if (!file) return;

    if (file.type !== 'application/pdf') {
      showFeedback('Please upload a valid PDF file.', 'error');
      fileInput.value = '';
      return;
    }

    const entry = {
      id:         uid(),
      name:       file.name,
      size:       file.size,
      uploadedAt: new Date().toISOString(),
      status:     'Pending',
      submittedBy: 'User'
    };

    addSubmission(entry);
    renderIndexTable();
    showFeedback(`"${file.name}" uploaded successfully!`, 'success');
    fileInput.value = '';
  });

  function showFeedback(msg, type) {
    feedback.textContent = (type === 'success' ? '✅ ' : '❌ ') + msg;
    feedback.className   = `upload-feedback ${type}`;
    feedback.style.display = 'block';
    setTimeout(() => { feedback.style.display = 'none'; }, 4000);
  }

  function renderIndexTable() {
    const list = getSubmissions();
    countBadge.textContent = list.length;

    if (list.length === 0) {
      tableBody.innerHTML = `
        <tr><td colspan="5">
          <div class="empty-state">
            <div class="icon">📂</div>
            <p>No forms submitted yet. Download, fill and upload your form above.</p>
          </div>
        </td></tr>`;
      return;
    }

    tableBody.innerHTML = list.map((s, i) => `
      <tr>
        <td>${i + 1}</td>
        <td>📄 ${s.name}</td>
        <td>${fmtSize(s.size)}</td>
        <td>${fmtDate(s.uploadedAt)}</td>
        <td>${statusBadge(s.status)}</td>
      </tr>
    `).join('');
  }

  renderIndexTable();
}

/* ==============================================================
   ADMIN PAGE logic
   ============================================================== */
function initAdminPage() {
  const tableBody  = document.getElementById('adminBody');
  if (!tableBody) return;    // not on admin page

  const searchInput  = document.getElementById('searchInput');
  const filterStatus = document.getElementById('filterStatus');
  const totalEl      = document.getElementById('statTotal');
  const pendingEl    = document.getElementById('statPending');
  const reviewedEl   = document.getElementById('statReviewed');
  const rejectedEl   = document.getElementById('statRejected');
  const clearAllBtn  = document.getElementById('clearAllBtn');

  /* ── MODAL ── */
  const modal         = document.getElementById('detailModal');
  const modalName     = document.getElementById('modalName');
  const modalSize     = document.getElementById('modalSize');
  const modalDate     = document.getElementById('modalDate');
  const modalStatus   = document.getElementById('modalStatus');
  const modalId       = document.getElementById('modalId');
  const modalClose    = document.getElementById('modalClose');
  const modalDelete   = document.getElementById('modalDelete');
  const modalApprove  = document.getElementById('modalApprove');
  const modalReject   = document.getElementById('modalReject');

  let currentId = null;

  function getFiltered() {
    const q  = (searchInput.value || '').toLowerCase();
    const st = filterStatus.value;
    return getSubmissions().filter(s => {
      const matchQ  = s.name.toLowerCase().includes(q) || s.id.includes(q);
      const matchSt = !st || s.status.toLowerCase() === st;
      return matchQ && matchSt;
    });
  }

  function renderStats() {
    const all = getSubmissions();
    totalEl.textContent    = all.length;
    pendingEl.textContent  = all.filter(s => s.status === 'Pending').length;
    reviewedEl.textContent = all.filter(s => s.status === 'Reviewed').length;
    rejectedEl.textContent = all.filter(s => s.status === 'Rejected').length;
  }

  function renderAdminTable() {
    const list = getFiltered();
    renderStats();

    if (list.length === 0) {
      tableBody.innerHTML = `
        <tr><td colspan="6">
          <div class="empty-state">
            <div class="icon">📭</div>
            <p>No submissions found.</p>
          </div>
        </td></tr>`;
      return;
    }

    tableBody.innerHTML = list.map((s, i) => `
      <tr>
        <td>${i + 1}</td>
        <td>📄 <strong>${s.name}</strong></td>
        <td>${fmtSize(s.size)}</td>
        <td>${fmtDate(s.uploadedAt)}</td>
        <td>${statusBadge(s.status)}</td>
        <td>
          <div style="display:flex;gap:6px;flex-wrap:wrap;">
            <button class="btn btn-outline btn-sm" onclick="openModal('${s.id}')">View</button>
            <button class="btn btn-success btn-sm" onclick="quickStatus('${s.id}','Reviewed')">✔</button>
            <button class="btn btn-danger btn-sm"  onclick="quickStatus('${s.id}','Rejected')">✖</button>
            <button class="btn btn-danger btn-sm"  onclick="quickDelete('${s.id}')">🗑</button>
          </div>
        </td>
      </tr>
    `).join('');
  }

  /* ── MODAL OPEN/CLOSE ── */
  window.openModal = function(id) {
    const s = getSubmissions().find(x => x.id === id);
    if (!s) return;
    currentId          = id;
    modalName.textContent   = s.name;
    modalSize.textContent   = fmtSize(s.size);
    modalDate.textContent   = fmtDate(s.uploadedAt);
    modalStatus.innerHTML   = statusBadge(s.status);
    modalId.textContent     = s.id;
    modal.classList.add('open');
  };

  modalClose.addEventListener('click', () => { modal.classList.remove('open'); currentId = null; });
  modal.addEventListener('click', (e) => { if (e.target === modal) { modal.classList.remove('open'); currentId = null; } });

  modalApprove.addEventListener('click', () => {
    if (!currentId) return;
    updateStatus(currentId, 'Reviewed');
    modal.classList.remove('open');
    renderAdminTable();
  });

  modalReject.addEventListener('click', () => {
    if (!currentId) return;
    updateStatus(currentId, 'Rejected');
    modal.classList.remove('open');
    renderAdminTable();
  });

  modalDelete.addEventListener('click', () => {
    if (!currentId) return;
    if (confirm('Delete this submission permanently?')) {
      deleteSubmission(currentId);
      modal.classList.remove('open');
      renderAdminTable();
    }
  });

  /* ── QUICK ACTIONS (called from table buttons) ── */
  window.quickStatus = function(id, status) {
    updateStatus(id, status);
    renderAdminTable();
  };

  window.quickDelete = function(id) {
    if (confirm('Delete this submission?')) {
      deleteSubmission(id);
      renderAdminTable();
    }
  };

  /* ── CLEAR ALL ── */
  clearAllBtn.addEventListener('click', () => {
    if (confirm('Clear ALL submissions? This cannot be undone.')) {
      localStorage.removeItem(STORAGE_KEY);
      renderAdminTable();
    }
  });

  /* ── SEARCH / FILTER ── */
  searchInput.addEventListener('input', renderAdminTable);
  filterStatus.addEventListener('change', renderAdminTable);

  /* ── EXPORT CSV ── */
  window.exportCSV = function() {
    const list = getSubmissions();
    if (!list.length) { alert('No data to export.'); return; }
    const header = ['#', 'File Name', 'Size', 'Uploaded At', 'Status'];
    const rows   = list.map((s, i) => [
      i + 1, `"${s.name}"`, fmtSize(s.size), fmtDate(s.uploadedAt), s.status
    ]);
    const csv = [header, ...rows].map(r => r.join(',')).join('\n');
    const blob = new Blob([csv], { type: 'text/csv' });
    const url  = URL.createObjectURL(blob);
    const a    = document.createElement('a');
    a.href     = url;
    a.download = 'submissions.csv';
    a.click();
    URL.revokeObjectURL(url);
  };

  /* ── SEED DEMO DATA if empty ── */
  if (getSubmissions().length === 0) {
    const demo = [
      { id: uid(), name: 'application_form_john.pdf',  size: 204800, uploadedAt: new Date(Date.now() - 86400000*2).toISOString(), status: 'Reviewed',  submittedBy: 'John Doe'    },
      { id: uid(), name: 'application_form_jane.pdf',  size: 153600, uploadedAt: new Date(Date.now() - 86400000).toISOString(),   status: 'Pending',   submittedBy: 'Jane Smith'  },
      { id: uid(), name: 'application_form_alex.pdf',  size: 307200, uploadedAt: new Date(Date.now() - 3600000).toISOString(),    status: 'Rejected',  submittedBy: 'Alex Brown'  },
      { id: uid(), name: 'application_form_sara.pdf',  size: 102400, uploadedAt: new Date().toISOString(),                        status: 'Pending',   submittedBy: 'Sara Lee'    },
    ];
    saveSubmissions(demo);
  }

  renderAdminTable();
}

/* ── BOOTSTRAP ── */
document.addEventListener('DOMContentLoaded', () => {
  initIndexPage();
  initAdminPage();
});
