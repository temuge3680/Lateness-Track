// system.js


import { initializeApp } from 'https://www.gstatic.com/firebasejs/10.12.0/firebase-app.js';
import { getFirestore, collection, addDoc, query, orderBy, getDocs, doc, deleteDoc, updateDoc, getDoc, where, onSnapshot, Timestamp } from 'https://www.gstatic.com/firebasejs/10.12.0/firebase-firestore.js';


if (typeof Chart !== 'undefined' && typeof ChartDataLabels !== 'undefined') {
  Chart.register(ChartDataLabels);
}


const firebaseConfig = {
  apiKey: "AIzaSyDCiss67D1gsHmOq4he7uh4qqudVDu8ygk",
  authDomain: "latenesstrack.firebaseapp.com",
  projectId: "latenesstrack",
  storageBucket: "latenesstrack.appspot.com",
  messagingSenderId: "157092467257",
  appId: "1:157092467257:web:e6cb230734a782fd28b3e8"
};


const app = initializeApp(firebaseConfig);
const db = getFirestore(app);


// DOM Elements
const classSelect = document.getElementById("classSelect");
const studentNameSelect = document.getElementById("studentName");
const minutesLateInput = document.getElementById("minutesLate");
const latenessForm = document.getElementById("latenessForm");
const latenessTableBody = document.getElementById("latenessTableBody");
const latenessTable = document.getElementById("latenessTable");
const analyticsTimeframeSelect = document.getElementById("analyticsTimeframeSelect");
const latenessTrendTimeframeSelect = document.getElementById("latenessTrendTimeframeSelect");
const latenessTrendChartCanvas = document.getElementById("latenessTrendChart");
const latenessTimeSlotChartCanvas = document.getElementById("latenessTimeSlotChart");
const classSummaryTableBody = document.getElementById("classSummaryTableBody");
const classSummaryTable = document.getElementById("classSummaryTable");
const downloadRecordsCsvButton = document.getElementById("downloadRecordsCsvButton");
const pieChartMetricSelect = document.getElementById('pieChartMetricSelect');
const classLatenessPieChartCanvas = document.getElementById('classLatenessPieChart');
// New: Search Input for Lateness Records (Corrected ID)
const latenessSearchInput = document.getElementById('latenessSearchInput');




const classesCollection = collection(db, 'classes');
const latenessRecordsCollection = collection(db, 'lateness_records');


let allLatenessRecords = [];
let latenessRecordsUnsubscribe = null;
let latenessTableSortState = { field: 'timestamp', direction: 'desc' };
let classSummaryTableSortState = { field: 'totalMinutesLate', direction: 'desc' };
let currentClassSummaryData = [];
let classLatenessPieChart;


const OTHER_THRESHOLD_PERCENTAGE = 5;
const DATALABEL_THRESHOLD_PERCENTAGE = 5;


function calculateDateRange(timeframe, returnFirestoreTimestamps = true) {
  const now = new Date();
  let startDate = new Date(now);
  let endDate = new Date(now);
  startDate.setHours(0,0,0,0);
  endDate.setHours(23,59,59,999);
  switch (timeframe) {
    case 'weekly':
      startDate.setDate(now.getDate() - now.getDay());
      startDate.setHours(0,0,0,0);
      endDate = new Date(startDate);
      endDate.setDate(startDate.getDate() + 6);
      endDate.setHours(23,59,59,999);
      break;
    case 'monthly':
      startDate = new Date(now.getFullYear(), now.getMonth(), 1);
      endDate = new Date(now.getFullYear(), now.getMonth() + 1, 0);
      startDate.setHours(0,0,0,0);
      endDate.setHours(23,59,59,999);
      break;
    case 'yearly':
      startDate = new Date(now.getFullYear(), 0, 1);
      endDate = new Date(now.getFullYear(), 11, 31);
      startDate.setHours(0,0,0,0);
      endDate.setHours(23,59,59,999);
      break;
    default: break;
  }
  return returnFirestoreTimestamps ? { startDate: Timestamp.fromDate(startDate), endDate: Timestamp.fromDate(endDate) } : { startDate, endDate };
}


async function fetchClasses() {
  try {
    const q = query(classesCollection, orderBy('Class'));
    const snap = await getDocs(q);
    const classes = [];
    snap.forEach(s => {
      const data = s.data();
      if (data && data.Class) classes.push({ docId: s.id, className: data.Class });
    });
    return classes;
  } catch {
    return [];
  }
}


async function populateClassSelect() {
  if (!classSelect) return;
  classSelect.innerHTML = '<option value="">Loading classes...</option>';
  if (studentNameSelect) {
    studentNameSelect.innerHTML = '<option value="">Select a Class First</option>';
    studentNameSelect.disabled = true;
  }
  const classes = await fetchClasses();
  classSelect.innerHTML = '<option value="">-- Select a Class --</option>';
  if (classes.length === 0) classSelect.innerHTML = '<option value="">No classes found</option>';
  else classes.forEach(c => {
    const opt = document.createElement('option');
    opt.value = c.docId;
    opt.textContent = c.className;
    classSelect.appendChild(opt);
  });
}


async function fetchStudentsForClass(classDocId) {
  if (!classDocId) return [];
  try {
    const classDocRef = doc(db, 'classes', classDocId);
    const snap = await getDoc(classDocRef);
    if (!snap.exists()) return [];
    const data = snap.data();
    if (!Array.isArray(data.names)) return [];
    return [...data.names].sort((a,b) => a.localeCompare(b)).map(n => ({ id: n, name: n }));
  } catch {
    return [];
  }
}


async function populateStudentSelect(classDocId) {
  if (!studentNameSelect) return;
  studentNameSelect.innerHTML = '<option value="">Loading students...</option>';
  studentNameSelect.disabled = true;
  if (!classDocId) {
    studentNameSelect.innerHTML = '<option value="">Select a Class First</option>';
    return;
  }
  const students = await fetchStudentsForClass(classDocId);
  studentNameSelect.innerHTML = '<option value="">-- Select a Student --</option>';
  if (students.length === 0) studentNameSelect.innerHTML = '<option value="">No students found in this class</option>';
  else {
    students.forEach(s => {
      const opt = document.createElement('option');
      opt.value = s.id;
      opt.textContent = s.name;
      studentNameSelect.appendChild(opt);
    });
    studentNameSelect.disabled = false;
  }
}


if (classSelect) {
  classSelect.addEventListener('change', async (e) => await populateStudentSelect(e.target.value));
}


function updateMinutesLate() {
  if (!minutesLateInput) return;
  const now = new Date();
  const schoolStart = new Date();
  schoolStart.setHours(7,40,0,0);
  const minutesLate = Math.max(0, Math.floor((now - schoolStart) / (1000 * 60)));
  minutesLateInput.value = String(minutesLate);
}
setInterval(updateMinutesLate, 1000);


if (latenessForm) {
  latenessForm.addEventListener("submit", async (e) => {
    e.preventDefault();
    const selectedClassDocId = classSelect.value;
    const className = classSelect.options[classSelect.selectedIndex]?.textContent || '';
    const selectedStudentName = studentNameSelect.value;
    const minutesLate = parseInt(minutesLateInput.value, 10);
    const today = new Date().toISOString().split("T")[0];
    const recordTimestamp = new Date();
    if (!selectedClassDocId || !selectedStudentName || isNaN(minutesLate) || minutesLate < 0) {
      alert("Please fill all fields correctly.");
      return;
    }
    try {
      await addDoc(latenessRecordsCollection, {
        classDocId: selectedClassDocId,
        className,
        studentName: selectedStudentName,
        minutesLate,
        date: today,
        timestamp: recordTimestamp
      });
      alert("Lateness record added successfully!");
      latenessForm.reset();
      updateMinutesLate();
      await populateClassSelect();
      showTab('recordsSection');
    } catch {
      alert("Error adding record.");
    }
  });
}


async function handleDeleteRecord(docId) {
  if (!confirm("Are you sure you want to delete this record?")) return;
  try {
    await deleteDoc(doc(latenessRecordsCollection, docId));
  } catch {
    alert("Failed to delete record.");
  }
}


let currentlyEditingCell = null;


async function saveEditedCell(inputElement, docId, fieldName, originalValue, tdElement) {
  const newValue = inputElement.value.trim();
  inputElement.removeEventListener('blur', inputElement.blurHandler);
  inputElement.removeEventListener('keydown', inputElement.keydownHandler);


  if (newValue === "" && fieldName !== 'minutesLate' || newValue.toString() === originalValue.toString()) {
    tdElement.textContent = originalValue;
    currentlyEditingCell = null;
    return;
  }


  let parsedValue = newValue;
  if (fieldName === 'minutesLate') {
    parsedValue = parseInt(newValue, 10);
    if (isNaN(parsedValue) || parsedValue < 0) {
      alert("Please enter a valid non-negative number for Minutes Late.");
      tdElement.textContent = originalValue;
      currentlyEditingCell = null;
      return;
    }
  } else if (fieldName === 'date') {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(newValue)) {
      alert("Invalid date format. Please use YYYY-MM-DD.");
      tdElement.textContent = originalValue;
      currentlyEditingCell = null;
      return;
    }
    const originalRecord = allLatenessRecords.find(rec => rec.docId === docId);
    const originalTimestamp = originalRecord ? originalRecord.timestamp : null;
    let newTimestamp = null;
    if (originalTimestamp instanceof Date) {
      newTimestamp = new Date(newValue);
      newTimestamp.setHours(originalTimestamp.getHours(), originalTimestamp.getMinutes(), originalTimestamp.getSeconds(), originalTimestamp.getMilliseconds());
    } else if (originalTimestamp && originalTimestamp.toDate) {
      const tempDate = originalTimestamp.toDate();
      newTimestamp = new Date(newValue);
      newTimestamp.setHours(tempDate.getHours(), tempDate.getMinutes(), tempDate.getSeconds(), tempDate.getMilliseconds());
    } else {
      newTimestamp = new Date(newValue);
      newTimestamp.setHours(0,0,0,0);
    }
    const oldDatePart = originalTimestamp ? (originalTimestamp.toDate ? originalTimestamp.toDate() : originalTimestamp).toISOString().split("T")[0] : null;
    const newDatePart = newTimestamp.toISOString().split("T")[0];
    if (newDatePart !== oldDatePart) {
      await updateDoc(doc(latenessRecordsCollection, docId), { date: newValue, timestamp: newTimestamp });
      tdElement.textContent = newValue;
      currentlyEditingCell = null;
      return;
    } else {
      tdElement.textContent = originalValue;
      currentlyEditingCell = null;
      return;
    }
  }


  tdElement.textContent = 'Saving...';
  try {
    await updateDoc(doc(latenessRecordsCollection, docId), { [fieldName]: parsedValue });
    tdElement.textContent = parsedValue;
  } catch {
    tdElement.textContent = originalValue;
    alert("Error updating record.");
  } finally {
    currentlyEditingCell = null;
  }
}


if (latenessTable) {
  latenessTable.addEventListener("dblclick", (event) => {
    const target = event.target;
    if (target.classList.contains('editable-cell') && target !== currentlyEditingCell) {
      if (currentlyEditingCell) {
        const prevInput = currentlyEditingCell.querySelector('input');
        if (prevInput) prevInput.blur();
      }
      currentlyEditingCell = target;
      const docId = target.closest('tr')?.dataset.docId;
      const fieldName = target.dataset.field;
      const originalValue = target.textContent;
      if (!docId || !fieldName) {
        currentlyEditingCell = null;
        return;
      }
      const input = document.createElement('input');
      input.classList.add('edit-input');
      input.value = originalValue;
      if (fieldName === 'date') {
        input.type = 'date';
        if (/^\d{4}-\d{2}-\d{2}$/.test(originalValue)) input.value = originalValue;
      } else if (fieldName === 'minutesLate') {
        input.type = 'number';
        input.min = "0";
      } else {
        input.type = 'text';
      }
      target.textContent = '';
      target.appendChild(input);
      input.focus();
      input.select();
      input.blurHandler = () => saveEditedCell(input, docId, fieldName, originalValue, target);
      input.keydownHandler = (e) => {
        if (e.key === 'Enter') { e.preventDefault(); input.blur(); }
        else if (e.key === 'Escape') { input.value = originalValue; input.blur(); }
      };
      input.addEventListener('blur', input.blurHandler);
      input.addEventListener('keydown', input.keydownHandler);
    }
  });
}


function renderLatenessTable(recordsToRender) {
  if (!latenessTableBody || document.getElementById('recordsSection').style.display === 'none') return;
  latenessTableBody.innerHTML = '';
  if (recordsToRender.length === 0) {
    latenessTableBody.innerHTML = '<tr><td colspan="5">No lateness records found.</td></tr>';
    return;
  }
  recordsToRender.forEach(recordWithId => {
    const row = latenessTableBody.insertRow();
    row.setAttribute('data-doc-id', recordWithId.docId);


    const studentNameCell = row.insertCell(0);
    studentNameCell.textContent = recordWithId.studentName;
    studentNameCell.classList.add('editable-cell');
    studentNameCell.dataset.field = 'studentName';


    const classNameCell = row.insertCell(1);
    classNameCell.textContent = recordWithId.className;
    classNameCell.classList.add('editable-cell');
    classNameCell.dataset.field = 'className';


    const dateCell = row.insertCell(2);
    dateCell.textContent = recordWithId.date;
    dateCell.classList.add('editable-cell');
    dateCell.dataset.field = 'date';


    const minutesLateCell = row.insertCell(3);
    minutesLateCell.textContent = recordWithId.minutesLate;
    minutesLateCell.dataset.field = 'minutesLate';
    minutesLateCell.classList.add('editable-cell');


    const actionsCell = row.insertCell(4);
    const deleteButton = document.createElement('button');
    deleteButton.textContent = 'Delete';
    deleteButton.classList.add('delete-btn');
    deleteButton.onclick = () => handleDeleteRecord(recordWithId.docId);
    actionsCell.appendChild(deleteButton);
  });
}


function sortLatenessRecordsClientSide(records, field, direction) {
  const sorted = [...records].sort((a,b) => {
    let aValue, bValue;
    if (field === 'date' || field === 'timestamp') {
      aValue = a.timestamp ? (a.timestamp instanceof Date ? a.timestamp.getTime() : a.timestamp.toDate().getTime()) : 0;
      bValue = b.timestamp ? (b.timestamp instanceof Date ? b.timestamp.getTime() : b.timestamp.toDate().getTime()) : 0;
    } else {
      aValue = a[field];
      bValue = b[field];
    }
    if (typeof aValue === 'string') return direction === 'asc' ? aValue.localeCompare(bValue) : bValue.localeCompare(aValue);
    return direction === 'asc' ? aValue - bValue : bValue - aValue;
  });
  return sorted;
}


function updateLatenessTableSortIndicators() {
  document.querySelectorAll('#latenessTable thead th .sort-icon').forEach(icon => icon.textContent = '');
  const currentHeader = document.querySelector(`#latenessTable thead th[data-sort-field="${latenessTableSortState.field}"]`);
  if (currentHeader) {
    const iconSpan = currentHeader.querySelector('.sort-icon');
    if (iconSpan) iconSpan.textContent = latenessTableSortState.direction === 'asc' ? ' ▲' : ' ▼';
  }
}


function handleLatenessTableSort(event) {
  const target = event.target.closest('th.sortable');
  if (!target || !target.dataset.sortField) return;
  const newSortField = target.dataset.sortField;
  if (newSortField === latenessTableSortState.field) latenessTableSortState.direction = latenessTableSortState.direction === 'asc' ? 'desc' : 'asc';
  else { latenessTableSortState.field = newSortField; latenessTableSortState.direction = 'asc'; }
  // Apply sort to the currently filtered records if a search is active
  const currentSearchQuery = latenessSearchInput ? latenessSearchInput.value : '';
  filterAndRenderLatenessRecords(currentSearchQuery);
}


// New: Function to filter and render records based on search query
function filterAndRenderLatenessRecords(searchQuery) {
  const lowerCaseQuery = searchQuery.toLowerCase();
  let filteredRecords = allLatenessRecords;


  if (lowerCaseQuery) {
    filteredRecords = allLatenessRecords.filter(record =>
      (record.studentName && record.studentName.toLowerCase().includes(lowerCaseQuery)) ||
      (record.className && record.className.toLowerCase().includes(lowerCaseQuery)) ||
      (record.date && record.date.toLowerCase().includes(lowerCaseQuery)) ||
      (record.minutesLate !== undefined && record.minutesLate.toString().includes(lowerCaseQuery))
    );
  }


  // Apply current sort state to the (potentially filtered) records
  const sortedFilteredRecords = sortLatenessRecordsClientSide(filteredRecords, latenessTableSortState.field, latenessTableSortState.direction);
  renderLatenessTable(sortedFilteredRecords);
  updateLatenessTableSortIndicators();
}




async function setupLatenessRecordsListener() {
  if (latenessRecordsUnsubscribe) latenessRecordsUnsubscribe();
  const oneYearAgo = new Date();
  oneYearAgo.setFullYear(oneYearAgo.getFullYear() - 1);
  oneYearAgo.setHours(0,0,0,0);
  const q = query(latenessRecordsCollection, where("timestamp", ">=", Timestamp.fromDate(oneYearAgo)), orderBy("timestamp", "desc"));
  latenessRecordsUnsubscribe = onSnapshot(q, (querySnapshot) => {
    allLatenessRecords = [];
    querySnapshot.forEach(docSnapshot => {
      const record = docSnapshot.data();
      const docId = docSnapshot.id;
      const recordTimestamp = record.timestamp instanceof Timestamp ? record.timestamp.toDate() : (record.timestamp instanceof Date ? record.timestamp : null);
      if (recordTimestamp) allLatenessRecords.push({ ...record, docId, timestamp: recordTimestamp });
    });
    // Modified: Call filterAndRenderLatenessRecords instead of direct renderLatenessTable
    const currentSearchQuery = latenessSearchInput ? latenessSearchInput.value : '';
    filterAndRenderLatenessRecords(currentSearchQuery);


    renderAnalyticsDisplay(allLatenessRecords);
    fetchAndRenderClassSummary();
  }, () => {
    if (latenessTableBody) latenessTableBody.innerHTML = '<tr><td colspan="5">Error loading records.</td></tr>';
    renderAnalyticsDisplay([]);
    renderClassSummaryTable([]);
    if (classLatenessPieChart) { classLatenessPieChart.destroy(); classLatenessPieChart = null; }
    alert("Error loading records.");
  });
}


// Class Summary
async function fetchAndRenderClassSummary() {
  if (!classSummaryTableBody || !analyticsTimeframeSelect) return;
  const selectedPeriod = analyticsTimeframeSelect.value;
  const { startDate, endDate } = calculateDateRange(selectedPeriod, false);
  const filteredRecords = allLatenessRecords.filter(record => record.timestamp >= startDate && record.timestamp <= endDate);


  const classesMap = new Map();
  filteredRecords.forEach(record => {
    const classId = record.classDocId;
    const minutesLate = record.minutesLate || 0;
    const studentName = record.studentName;
    if (!classesMap.has(classId)) classesMap.set(classId, { totalMinutesLate: 0, uniqueStudentsSet: new Set(), classData: null });
    const stats = classesMap.get(classId);
    stats.totalMinutesLate += minutesLate;
    stats.uniqueStudentsSet.add(studentName);
  });


  const classDocIdsToFetch = Array.from(classesMap.keys());
  if (classDocIdsToFetch.length > 0) {
    const promises = [];
    for (let i = 0; i < classDocIdsToFetch.length; i += 10) {
      const chunk = classDocIdsToFetch.slice(i, i + 10);
      promises.push(getDocs(query(classesCollection, where("__name__", "in", chunk))));
    }
    const snapshots = await Promise.all(promises);
    snapshots.forEach(snap => snap.forEach(d => {
      if (classesMap.has(d.id)) classesMap.get(d.id).classData = { id: d.id, Class: d.data().Class };
    }));
  }


  currentClassSummaryData = Array.from(classesMap.values())
    .filter(item => item.classData)
    .map(item => ({
      classId: item.classData.id,
      className: item.classData.Class,
      totalMinutesLate: item.totalMinutesLate,
      numberOfStudents: item.uniqueStudentsSet.size,
    }));


  const sortedData = sortClassSummaryData(currentClassSummaryData, classSummaryTableSortState.field, classSummaryTableSortState.direction);
  renderClassSummaryTable(sortedData);
  updateClassSummaryTableSortIndicators();
  renderClassLatenessPieChart();
}


function renderClassSummaryTable(dataToRender) {
  if (!classSummaryTableBody) return;
  classSummaryTableBody.innerHTML = "";
  if (dataToRender.length === 0) {
    classSummaryTableBody.innerHTML = '<tr><td colspan="3">No class lateness records for this period.</td></tr>';
    return;
  }
  dataToRender.forEach(item => {
    const row = classSummaryTableBody.insertRow();
    row.insertCell().textContent = item.className;
    row.insertCell().textContent = item.totalMinutesLate;
    row.insertCell().textContent = item.numberOfStudents;
  });
}


function sortClassSummaryData(data, field, direction) {
  const sorted = [...data].sort((a,b) => {
    const aValue = a[field], bValue = b[field];
    if (typeof aValue === 'string') return direction === 'asc' ? aValue.localeCompare(bValue) : bValue.localeCompare(aValue);
    return direction === 'asc' ? aValue - bValue : bValue - aValue;
  });
  return sorted;
}


function updateClassSummaryTableSortIndicators() {
  document.querySelectorAll('#classSummaryTable thead th .sort-icon').forEach(icon => icon.classList.remove('sort-asc', 'sort-desc'));
  const currentHeader = document.querySelector(`#classSummaryTable thead th[data-sort-field="${classSummaryTableSortState.field}"]`);
  if (currentHeader) {
    const iconSpan = currentHeader.querySelector('.sort-icon');
    if (iconSpan) iconSpan.classList.add(classSummaryTableSortState.direction === 'asc' ? 'sort-asc' : 'sort-desc');
  }
}


function handleClassSummaryTableSort(event) {
  const target = event.target.closest('th.sortable');
  if (!target || !target.dataset.sortField) return;
  const newSortField = target.dataset.sortField;
  if (newSortField === classSummaryTableSortState.field) classSummaryTableSortState.direction = classSummaryTableSortState.direction === 'asc' ? 'desc' : 'asc';
  else { classSummaryTableSortState.field = newSortField; classSummaryTableSortState.direction = 'asc'; }
  const sortedData = sortClassSummaryData(currentClassSummaryData, classSummaryTableSortState.field, classSummaryTableSortState.direction);
  renderClassSummaryTable(sortedData);
  updateClassSummaryTableSortIndicators();
}


// Analytics
function renderAnalyticsDisplay(rawRecords) {
  renderLatenessTrendChart(rawRecords);
  renderLatenessTimeSlotChart(rawRecords);
}


function generateColors(numColors) {
  const colorPalette = ['#FF6384','#36A2EB','#FFCE56','#4BC0C0','#9966FF','#FF9F40','#00BCD4','#8BC34A','#FFCDD2','#B39DDB','#80C782','#FF8A65','#DCE775','#64B5F6','#FFAB91'];
  const colors = [];
  for (let i = 0; i < numColors; i++) {
    if (i < colorPalette.length) colors.push(colorPalette[i]);
    else {
      const hue = (i * 137.508) % 360;
      colors.push(`hsl(${hue},70%,60%)`);
    }
  }
  return colors;
}


function renderClassLatenessPieChart() {
  const classData = currentClassSummaryData;
  const selectedMetric = pieChartMetricSelect ? pieChartMetricSelect.value : 'totalMinutesLate';
  const ctx = classLatenessPieChartCanvas ? classLatenessPieChartCanvas.getContext('2d') : null;
  if (!ctx) return;
  if (classLatenessPieChart) { classLatenessPieChart.destroy(); classLatenessPieChart = null; }


  let chartDataFiltered = classData.filter(item => item[selectedMetric] > 0);
  chartDataFiltered.sort((a,b) => b[selectedMetric] - a[selectedMetric]);


  let finalLabels = [], finalDataValues = [];
  const totalForMetric = chartDataFiltered.reduce((s,i) => s + i[selectedMetric], 0);
  let otherValue = 0, otherCount = 0;
  chartDataFiltered.forEach(item => {
    const percentage = totalForMetric > 0 ? (item[selectedMetric] / totalForMetric) * 100 : 0;
    if (percentage < OTHER_THRESHOLD_PERCENTAGE && chartDataFiltered.length > 1) {
      otherValue += item[selectedMetric];
      otherCount++;
    } else {
      finalLabels.push(item.className);
      finalDataValues.push(item[selectedMetric]);
    }
  });
  if (otherValue > 0) {
    finalLabels.push(`Other (${otherCount} classes)`);
    finalDataValues.push(otherValue);
  }
  if (finalDataValues.length === 0) {
    ctx.clearRect(0,0,ctx.canvas.width,ctx.canvas.height);
    ctx.font = '16px Arial';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#666';
    ctx.fillText('No data available for chart in this period.', ctx.canvas.width/2, ctx.canvas.height/2);
    return;
  }


  const backgroundColors = generateColors(finalLabels.length);


  const chartConfig = {
    type: 'pie',
    data: { labels: finalLabels, datasets: [{ data: finalDataValues, backgroundColor: backgroundColors, hoverOffset:15, borderColor:'#fff', borderWidth:2 }] },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      animation: { animateRotate: true, animateScale: true, duration: 1200, easing: 'easeInOutQuart' },
      plugins: {
        legend: { position: 'right', align:'start', labels:{ color:'#333', font:{ size:12 }, padding:10 }, onClick: (e,legendItem) => {
          const ci = legendItem.chart || e.chart;
          const index = legendItem.index;
          const meta = ci.getDatasetMeta(0);
          meta.data[index].hidden = !meta.data[index].hidden;
          ci.update();
        }},
        title: { display: true, text: selectedMetric === 'totalMinutesLate' ? 'Total Minutes Late per Class' : 'Number of Students Late per Class',
                 font:{ size:18, weight:'bold' }, color:'#2c3e50', padding:{top:10,bottom:20} },
        tooltip: {
          backgroundColor: 'rgba(0,0,0,0.85)', titleFont:{ size:14, weight:'bold' }, bodyFont:{ size:13 }, padding:15, cornerRadius:8,
          callbacks: { label: function(context) {
            const label = context.label || '';
            const value = context.parsed;
            const total = context.dataset.data.reduce((a,c) => a + c, 0);
            const percentage = total > 0 ? ((value / total) * 100).toFixed(1) : 0;
            const unit = selectedMetric === 'totalMinutesLate' ? ' mins' : ' students';
            return `${label}: ${value}${unit} (${percentage}%)`;
          }}
        },
        datalabels: {
          color: '#fff',
          formatter: (value, ctx) => {
            const total = ctx.dataset.data.reduce((acc, cur) => acc + cur, 0);
            const percentage = total > 0 ? (value / total) * 100 : 0;
            if (percentage < DATALABEL_THRESHOLD_PERCENTAGE) return '';
            const unit = selectedMetric === 'totalMinutesLate' ? 'm' : 's';
            return `${value}${unit}\n(${percentage.toFixed(1)}%)`;
          },
          font: { weight:'bold', size:11 }, anchor:'end', align:'start', offset:10
        }
      }
    },
    plugins: [ChartDataLabels]
  };


  classLatenessPieChart = new Chart(ctx, chartConfig);
}


function getGradient(chart, color) {
  const ctx = chart.canvas.getContext('2d');
  const gradient = ctx.createLinearGradient(0,0,0,chart.height);
  gradient.addColorStop(0, color.replace('0.7','1'));
  gradient.addColorStop(1, color.replace('0.7','0.3'));
  return gradient;
}


const commonChartOptions = {
  responsive: true,
  maintainAspectRatio: false,
  animation: { duration: 800, easing: 'easeOutQuart' },
  layout: { padding: { top: 15, bottom: 5, left: 20, right: 5 } },
  plugins: { legend: { display: false }, title: { display: true, font: { size: 14, weight: 'bold' }, padding: { top: 10, bottom: 10 }, color: '#333' }, tooltip: {
    backgroundColor: 'rgba(0,0,0,0.8)', titleFont: { size:13, weight: 'bold' }, bodyFont: { size:12 }, padding: 12, cornerRadius: 8, displayColors: false,
    callbacks: { label: function(context) { let label = context.dataset.label || ''; if (label) label += ': '; if (context.parsed.y !== null) label += context.parsed.y + (label.includes('Minutes') ? 'm' : 's'); return label; } }
  }, datalabels: { anchor: 'end', align: 'top', offset: 4, formatter: (value) => value > 0 ? value : '', font: { weight: 'bold', size: 10, color: '#444' }, color: '#333' } },
  scales: {
    y: { beginAtZero: true, grid: { display: true, drawBorder: false, color: 'rgba(0,0,0,0.08)' }, ticks: { font: { size: 10 }, color: '#666', padding: 10, precision: 0 }, title: { display: true, font: { size: 12, weight: 'bold' }, color: '#444', padding: { top: 10, bottom: 5 } } },
    x: { grid: { display: false }, ticks: { font: { size: 9 }, color: '#666', maxRotation: 60, minRotation: 60, padding: 5 }, title: { display: false } }
  }
};


function aggregateLatenessTrend(records, timeframe) {
  const { startDate, endDate } = calculateDateRange(timeframe, false);
  const filteredRecords = records.filter(r => r.timestamp >= startDate && r.timestamp <= endDate);
  const aggregation = {};
  const labels = [];
  const daysOfWeek = ['Sunday','Monday','Tuesday','Wednesday','Thursday','Friday','Saturday'];
  const monthsOfYear = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
  if (timeframe === 'today') {
    const s = new Set();
    filteredRecords.forEach(r => s.add(r.studentName));
    labels.push('Today');
    aggregation['Today'] = s;
  } else if (timeframe === 'weekly') {
    for (let i=0;i<7;i++){ aggregation[daysOfWeek[i]] = new Set(); labels.push(daysOfWeek[i]); }
    filteredRecords.forEach(r => aggregation[daysOfWeek[r.timestamp.getDay()]]?.add(r.studentName));
  } else if (timeframe === 'monthly') {
    const numDays = new Date(startDate.getFullYear(), startDate.getMonth()+1, 0).getDate();
    for (let i=1;i<=numDays;i++){ aggregation[i] = new Set(); labels.push(String(i)); }
    filteredRecords.forEach(r => aggregation[r.timestamp.getDate()]?.add(r.studentName));
  } else {
    for (let i=0;i<12;i++){ aggregation[monthsOfYear[i]] = new Set(); labels.push(monthsOfYear[i]); }
    filteredRecords.forEach(r => aggregation[monthsOfYear[r.timestamp.getMonth()]]?.add(r.studentName));
  }
  const data = labels.map(label => aggregation[label] ? aggregation[label].size : 0);
  return { labels, data };
}


function renderLatenessTrendChart(rawRecords) {
  if (!latenessTrendChartCanvas || typeof Chart === 'undefined') return;
  if (window.latenessTrendChartInstance) window.latenessTrendChartInstance.destroy();
  const currentSelection = latenessTrendTimeframeSelect ? latenessTrendTimeframeSelect.value : 'today';
  const { labels, data } = aggregateLatenessTrend(rawRecords, currentSelection);
  const ctx = latenessTrendChartCanvas.getContext('2d');
  const options = JSON.parse(JSON.stringify(commonChartOptions));
  options.plugins.title.text = `Lateness Trend (${currentSelection.charAt(0).toUpperCase()+currentSelection.slice(1)})`;
  options.scales.y.title.text = 'Total Students Late';
  options.plugins.datalabels.formatter = (value) => value > 0 ? value + 's' : '';
  window.latenessTrendChartInstance = new Chart(ctx, {
    type: 'line',
    data: { labels, datasets: [{ label: 'Total Students Late', data, backgroundColor: 'rgba(255,159,64,0.2)', borderColor: 'rgba(255,159,64,1)', borderWidth:2, fill:true, tension:0.3, pointBackgroundColor:'rgba(255,159,64,1)', pointBorderColor:'#fff', pointRadius:4, pointHoverRadius:6, pointHitRadius:10, pointBorderWidth:2 }] },
    options
  });
}


function aggregateLatenessByTimeSlot(records) {
  const aggregation = {};
  const labels = [];
  const startHour = 7, startMinute = 40, endHour = 8, endMinute = 25, intervalMinutes = 5;
  let currentHour = startHour, currentMinute = startMinute;
  while (currentHour < endHour || (currentHour === endHour && currentMinute <= endMinute)) {
    const label = `${String(currentHour).padStart(2,'0')}:${String(currentMinute).padStart(2,'0')}`;
    labels.push(label);
    aggregation[label] = new Set();
    currentMinute += intervalMinutes;
    if (currentMinute >= 60) { currentMinute -= 60; currentHour++; }
  }
  const today = new Date(); today.setHours(0,0,0,0);
  const tomorrow = new Date(today); tomorrow.setDate(tomorrow.getDate() + 1);
  const recordsForToday = records.filter(r => r.timestamp && r.timestamp >= today && r.timestamp < tomorrow);
  recordsForToday.forEach(record => {
    const recordHour = record.timestamp.getHours();
    const recordMinute = record.timestamp.getMinutes();
    let matchedSlot = null;
    let tempHour = startHour, tempMinute = startMinute;
    while (tempHour < endHour || (tempHour === endHour && tempMinute <= endMinute)) {
      const slotLabel = `${String(tempHour).padStart(2,'0')}:${String(tempMinute).padStart(2,'0')}`;
      let slotEndHour = tempHour;
      let slotEndMinute = tempMinute + intervalMinutes;
      if (slotEndMinute >= 60) { slotEndMinute -= 60; slotEndHour++; }
      const slotEnd = slotEndHour * 60 + slotEndMinute;
      const recordTime = recordHour * 60 + recordMinute;
      const slotStart = tempHour * 60 + tempMinute;
      if (recordTime >= slotStart && recordTime < slotEnd) { matchedSlot = slotLabel; break; }
      tempMinute += intervalMinutes;
      if (tempMinute >= 60) { tempMinute -= 60; tempHour++; }
    }
    if (matchedSlot && aggregation.hasOwnProperty(matchedSlot)) aggregation[matchedSlot].add(record.studentName);
  });
  const data = labels.map(label => aggregation[label] ? aggregation[label].size : 0);
  return { labels, data };
}


function renderLatenessTimeSlotChart(rawRecords) {
  if (!latenessTimeSlotChartCanvas || typeof Chart === 'undefined') return;
  if (window.latenessTimeSlotChartInstance) window.latenessTimeSlotChartInstance.destroy();
  const { labels, data } = aggregateLatenessByTimeSlot(rawRecords);
  const ctx = latenessTimeSlotChartCanvas.getContext('2d');
  const options = JSON.parse(JSON.stringify(commonChartOptions));
  options.plugins.title.text = 'Lateness by Time Slot (Today)';
  options.scales.y.title.text = 'Total Students Late';
  options.plugins.datalabels.formatter = (value) => value > 0 ? value + 's' : '';
  const chart = new Chart(ctx, {
    type: 'bar',
    data: { labels, datasets: [{ label: 'Students Late', data, backgroundColor: 'rgba(54,162,235,0.7)', borderColor: 'rgba(54,162,235,1)', borderWidth:1, borderRadius:4, barPercentage:0.8, categoryPercentage:0.7 }] },
    options
  });
  chart.data.datasets[0].backgroundColor = getGradient(chart, 'rgba(54, 162, 235, 0.7)');
  chart.update();
  return chart;
}


// CSV
function convertRecordsToCsv(records) {
  if (!records || records.length === 0) return "";
  const headers = ['Student Name','Class Name','Minutes Late','Date'];
  const csvRows = [headers.join(',')];
  records.forEach(record => {
    const escapeCsvField = (field) => {
      if (typeof field === 'string' && (field.includes(',') || field.includes('"') || field.includes('\n'))) return `"${field.replace(/"/g,'""')}"`;
      return field;
    };
    csvRows.push([escapeCsvField(record.studentName), escapeCsvField(record.className), escapeCsvField(record.minutesLate), escapeCsvField(record.date)].join(','));
  });
  return csvRows.join('\n');
}


function downloadCsvFile(csvString, filename) {
  const blob = new Blob([csvString], { type: 'text/csv;charset=utf-8;' });
  const link = document.createElement('a');
  if (link.download !== undefined) {
    const url = URL.createObjectURL(blob);
    link.setAttribute('href', url);
    link.setAttribute('download', filename);
    link.style.visibility = 'hidden';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  } else {
    window.open('data:text/csv;charset=utf-8,' + encodeURIComponent(csvString));
  }
}


// Tabs
function showTab(tabId) {
  document.querySelectorAll(".tab-content").forEach(el => el.style.display = "none");
  const tabToShow = document.getElementById(tabId);
  if (tabToShow) tabToShow.style.display = "block";
  document.querySelectorAll(".tab-button").forEach(btn => btn.classList.remove("active"));
  const activeButton = document.querySelector(`.tab-button[onclick*="${tabId}"]`);
  if (activeButton) activeButton.classList.add("active");


  if (tabId === 'analyticsSection') {
    if (allLatenessRecords.length > 0) {
      renderAnalyticsDisplay(allLatenessRecords);
      fetchAndRenderClassSummary();
    } else {
      renderAnalyticsDisplay([]);
      renderClassSummaryTable([]);
      if (classLatenessPieChart) { classLatenessPieChart.destroy(); classLatenessPieChart = null; }
    }
  } else if (tabId === 'recordsSection') {
    // Modified: Use filterAndRenderLatenessRecords to correctly apply search and sort
    const currentSearchQuery = latenessSearchInput ? latenessSearchInput.value : '';
    filterAndRenderLatenessRecords(currentSearchQuery);
  }
}
window.showTab = showTab;


window.onload = async () => {
  updateMinutesLate();
  await populateClassSelect();
  await setupLatenessRecordsListener();
  showTab('recordsSection');


  const latenessTableHeader = latenessTable?.querySelector('thead tr');
  if (latenessTableHeader) latenessTableHeader.addEventListener('click', handleLatenessTableSort);
  updateLatenessTableSortIndicators();


  const classSummaryTableHeader = classSummaryTable?.querySelector('thead tr');
  if (classSummaryTableHeader) classSummaryTableHeader.addEventListener('click', handleClassSummaryTableSort);
  updateClassSummaryTableSortIndicators();


  if (latenessTrendTimeframeSelect) {
    latenessTrendTimeframeSelect.addEventListener('change', () => { if (allLatenessRecords.length > 0) renderAnalyticsDisplay(allLatenessRecords); });
    latenessTrendTimeframeSelect.value = 'today';
  }


  if (analyticsTimeframeSelect) {
    analyticsTimeframeSelect.addEventListener('change', fetchAndRenderClassSummary);
    analyticsTimeframeSelect.value = 'today';
  }


  if (pieChartMetricSelect) pieChartMetricSelect.addEventListener('change', renderClassLatenessPieChart);


  if (downloadRecordsCsvButton) {
    downloadRecordsCsvButton.addEventListener('click', () => {
      // It's a good idea to download the *currently filtered* records if a search is active.
      // For now, it downloads all, but you could modify this to:
      // const currentlyDisplayedRecords = filterAndRenderLatenessRecords(latenessSearchInput.value || '');
      // const csv = convertRecordsToCsv(currentlyDisplayedRecords);
      const csv = convertRecordsToCsv(allLatenessRecords); // Currently downloads ALL records
      const filename = `lateness_records_${new Date().toISOString().split('T')[0]}.csv`;
      downloadCsvFile(csv, filename);
    });
  }


  // New: Event listener for the search input
  if (latenessSearchInput) {
    latenessSearchInput.addEventListener('input', (event) => {
      filterAndRenderLatenessRecords(event.target.value);
    });
  }
};





