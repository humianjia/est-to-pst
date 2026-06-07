const DAY_MS = 24 * 60 * 60 * 1000;

const ZONES = {
  ET: {
    timeZone: "America/New_York",
    city: "New York",
    label: "EST / EDT",
    short: "ET",
  },
  PT: {
    timeZone: "America/Los_Angeles",
    city: "Los Angeles",
    label: "PST / PDT",
    short: "PT",
  },
  CT: {
    timeZone: "America/Chicago",
    city: "Chicago",
    label: "CST / CDT",
    short: "CT",
  },
};

const DIRECTIONS = {
  EST_TO_PST: {
    source: ZONES.ET,
    target: ZONES.PT,
  },
  PST_TO_EST: {
    source: ZONES.PT,
    target: ZONES.ET,
  },
};

const state = {
  direction: "EST_TO_PST",
  ampm: "AM",
  showThirdZone: false,
};

const dom = {
  offsetPill: document.getElementById("offset-pill"),
  converterDate: document.getElementById("converter-date"),
  converterHour: document.getElementById("converter-hour"),
  converterMinute: document.getElementById("converter-minute"),
  ampmGroup: document.getElementById("ampm-group"),
  directionGroup: document.getElementById("direction-group"),
  nowButton: document.getElementById("now-button"),
  converterSourceNote: document.getElementById("converter-source-note"),
  converterTargetLabel: document.getElementById("converter-target-label"),
  converterTargetCity: document.getElementById("converter-target-city"),
  converterResultTime: document.getElementById("converter-result-time"),
  converterResultDate: document.getElementById("converter-result-date"),
  converterDayNote: document.getElementById("converter-day-note"),
  copyConversion: document.getElementById("copy-conversion"),
  estTime: document.getElementById("est-time"),
  estDate: document.getElementById("est-date"),
  estZoneLabel: document.getElementById("est-zone-label"),
  pstTime: document.getElementById("pst-time"),
  pstDate: document.getElementById("pst-date"),
  pstZoneLabel: document.getElementById("pst-zone-label"),
  estClockCard: document.getElementById("est-clock-card"),
  pstClockCard: document.getElementById("pst-clock-card"),
  clockOffset: document.getElementById("clock-offset"),
  copyEst: document.getElementById("copy-est"),
  copyPst: document.getElementById("copy-pst"),
  chartBody: document.getElementById("chart-body"),
  chartSearch: document.getElementById("chart-search"),
  plannerRange: document.getElementById("planner-range"),
  plannerInlineTime: document.getElementById("planner-inline-time"),
  plannerEtCard: document.getElementById("planner-et-card"),
  plannerPtCard: document.getElementById("planner-pt-card"),
  plannerEtTime: document.getElementById("planner-et-time"),
  plannerPtTime: document.getElementById("planner-pt-time"),
  plannerCtTime: document.getElementById("planner-ct-time"),
  plannerEtState: document.getElementById("planner-et-state"),
  plannerPtState: document.getElementById("planner-pt-state"),
  plannerCtState: document.getElementById("planner-ct-state"),
  plannerBestSlots: document.getElementById("planner-best-slots"),
  copyInvite: document.getElementById("copy-invite"),
  toggleThirdZone: document.getElementById("toggle-third-zone"),
  plannerThirdCard: document.getElementById("planner-third-card"),
  toast: document.getElementById("toast"),
};

let toastTimer = null;
let chartRows = [];

function pad(value) {
  return String(value).padStart(2, "0");
}

function clamp(value, min, max) {
  return Math.min(max, Math.max(min, value));
}

function getZoneParts(date, timeZone) {
  const formatter = new Intl.DateTimeFormat("en-CA", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hour12: false,
  });

  const parts = formatter.formatToParts(date);
  const map = {};

  for (const part of parts) {
    if (part.type !== "literal") {
      map[part.type] = part.value;
    }
  }

  const hour = Number(map.hour) === 24 ? 0 : Number(map.hour);

  return {
    year: Number(map.year),
    month: Number(map.month),
    day: Number(map.day),
    hour,
    minute: Number(map.minute),
    second: Number(map.second),
  };
}

function getZoneAbbreviation(date, timeZone) {
  const formatter = new Intl.DateTimeFormat("en-US", {
    timeZone,
    timeZoneName: "short",
  });

  const part = formatter
    .formatToParts(date)
    .find((item) => item.type === "timeZoneName");

  return part ? part.value : "";
}

function getTimeZoneOffset(date, timeZone) {
  const parts = getZoneParts(date, timeZone);
  const asUtc = Date.UTC(
    parts.year,
    parts.month - 1,
    parts.day,
    parts.hour,
    parts.minute,
    parts.second,
  );
  return (asUtc - date.getTime()) / 60000;
}

function zonedTimeToUtc(parts, timeZone) {
  const utcGuess = Date.UTC(
    parts.year,
    parts.month - 1,
    parts.day,
    parts.hour,
    parts.minute,
    parts.second || 0,
  );
  const firstOffset = getTimeZoneOffset(new Date(utcGuess), timeZone);
  let correctedUtc = utcGuess - firstOffset * 60000;
  const secondOffset = getTimeZoneOffset(new Date(correctedUtc), timeZone);

  if (secondOffset !== firstOffset) {
    correctedUtc = utcGuess - secondOffset * 60000;
  }

  return new Date(correctedUtc);
}

function getTodayInZone(timeZone) {
  const parts = getZoneParts(new Date(), timeZone);
  return {
    year: parts.year,
    month: parts.month,
    day: parts.day,
  };
}

function formatDateInput(parts) {
  return `${parts.year}-${pad(parts.month)}-${pad(parts.day)}`;
}

function parseDateInput(value, fallbackZone) {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);

  if (!match) {
    return getTodayInZone(fallbackZone);
  }

  return {
    year: Number(match[1]),
    month: Number(match[2]),
    day: Number(match[3]),
  };
}

function to24Hour(hour12, ampm) {
  let hour = clamp(Number(hour12) || 12, 1, 12);

  if (ampm === "AM" && hour === 12) {
    hour = 0;
  }

  if (ampm === "PM" && hour !== 12) {
    hour += 12;
  }

  return hour;
}

function to12Hour(hour24) {
  const ampm = hour24 >= 12 ? "PM" : "AM";
  const normalized = hour24 % 12 === 0 ? 12 : hour24 % 12;
  return {
    hour: normalized,
    ampm,
  };
}

function formatTime(date, timeZone, withSeconds = false) {
  return new Intl.DateTimeFormat("en-US", {
    timeZone,
    hour: "2-digit",
    minute: "2-digit",
    second: withSeconds ? "2-digit" : undefined,
    hour12: true,
  }).format(date);
}

function formatDate(date, timeZone) {
  return new Intl.DateTimeFormat("en-US", {
    timeZone,
    weekday: "short",
    month: "short",
    day: "2-digit",
    year: "numeric",
  }).format(date);
}

function formatDayOffset(dayOffset) {
  if (dayOffset === 0) {
    return "Same day";
  }

  if (dayOffset > 0) {
    return `Next day · +${dayOffset} day`;
  }

  return `Previous day · ${dayOffset} day`;
}

function normalizeDigitsInput(input, min, max) {
  const digits = input.value.replace(/\D/g, "");

  if (!digits) {
    input.value = "";
    return;
  }

  const value = clamp(Number(digits), min, max);
  input.value = pad(value);
}

function setActiveButtons(group, attribute, value) {
  const buttons = group.querySelectorAll("button");
  buttons.forEach((button) => {
    button.classList.toggle("is-active", button.dataset[attribute] === value);
  });
}

function showToast(message) {
  dom.toast.textContent = message;
  dom.toast.classList.add("is-visible");

  if (toastTimer) {
    clearTimeout(toastTimer);
  }

  toastTimer = setTimeout(() => {
    dom.toast.classList.remove("is-visible");
  }, 1800);
}

async function copyText(text, successMessage) {
  try {
    if (navigator.clipboard && window.isSecureContext) {
      await navigator.clipboard.writeText(text);
    } else {
      const textarea = document.createElement("textarea");
      textarea.value = text;
      textarea.setAttribute("readonly", "");
      textarea.style.position = "fixed";
      textarea.style.opacity = "0";
      document.body.appendChild(textarea);
      textarea.select();
      document.execCommand("copy");
      document.body.removeChild(textarea);
    }
    showToast(successMessage);
  } catch (error) {
    showToast("Copy failed. Please copy it manually.");
  }
}

function updateOffsetPill(now = new Date()) {
  const difference =
    Math.abs(
      (getTimeZoneOffset(now, ZONES.ET.timeZone) -
        getTimeZoneOffset(now, ZONES.PT.timeZone)) /
        60,
    ) || 3;

  const etAbbr = getZoneAbbreviation(now, ZONES.ET.timeZone);
  const ptAbbr = getZoneAbbreviation(now, ZONES.PT.timeZone);
  dom.offsetPill.textContent = `${etAbbr} ↔ ${ptAbbr} · ${difference.toFixed(0)} hours`;
  dom.clockOffset.textContent = `${difference.toFixed(0)}-hour difference`;
}

function syncConverterLabels() {
  const config = DIRECTIONS[state.direction];
  dom.converterSourceNote.textContent = `Input is interpreted in ${config.source.label}`;
  dom.converterTargetLabel.textContent = config.target.label;
  dom.converterTargetCity.textContent = config.target.city;
  setActiveButtons(dom.directionGroup, "direction", state.direction);
  setActiveButtons(dom.ampmGroup, "ampm", state.ampm);
}

function setConverterToNow() {
  const config = DIRECTIONS[state.direction];
  const nowParts = getZoneParts(new Date(), config.source.timeZone);
  const twelveHour = to12Hour(nowParts.hour);

  dom.converterDate.value = formatDateInput(nowParts);
  dom.converterHour.value = pad(twelveHour.hour);
  dom.converterMinute.value = pad(nowParts.minute);
  state.ampm = twelveHour.ampm;
  syncConverterLabels();
  updateConverter();
}

function getConverterUtcDate() {
  const config = DIRECTIONS[state.direction];
  const dateParts = parseDateInput(dom.converterDate.value, config.source.timeZone);
  const hour = clamp(Number(dom.converterHour.value) || 12, 1, 12);
  const minute = clamp(Number(dom.converterMinute.value) || 0, 0, 59);
  const sourceDate = zonedTimeToUtc(
    {
      ...dateParts,
      hour: to24Hour(hour, state.ampm),
      minute,
      second: 0,
    },
    config.source.timeZone,
  );

  return { sourceDate, dateParts };
}

function updateConverter() {
  syncConverterLabels();

  const config = DIRECTIONS[state.direction];
  const { sourceDate, dateParts } = getConverterUtcDate();
  const targetParts = getZoneParts(sourceDate, config.target.timeZone);
  const dayOffset = Math.round(
    (Date.UTC(targetParts.year, targetParts.month - 1, targetParts.day) -
      Date.UTC(dateParts.year, dateParts.month - 1, dateParts.day)) /
      DAY_MS,
  );

  dom.converterResultTime.textContent = formatTime(sourceDate, config.target.timeZone);
  dom.converterResultDate.textContent = formatDate(sourceDate, config.target.timeZone);
  dom.converterDayNote.textContent = formatDayOffset(dayOffset);
  dom.copyConversion.dataset.copy = `${formatDate(
    sourceDate,
    config.source.timeZone,
  )} ${formatTime(sourceDate, config.source.timeZone)} ${config.source.short} = ${formatTime(
    sourceDate,
    config.target.timeZone,
  )} ${config.target.short}`;
}

function updateSingleClock(now, zoneKey, timeEl, dateEl, zoneEl, cardEl) {
  const zone = ZONES[zoneKey];
  const time = formatTime(now, zone.timeZone, true);
  const date = formatDate(now, zone.timeZone);
  const abbreviation = getZoneAbbreviation(now, zone.timeZone);

  timeEl.textContent = time;
  dateEl.textContent = date;
  zoneEl.textContent = abbreviation;
  cardEl.dataset.copy = `${zone.city} · ${date} ${time} ${abbreviation}`;
}

function updateClocks() {
  const now = new Date();
  updateSingleClock(now, "ET", dom.estTime, dom.estDate, dom.estZoneLabel, dom.estClockCard);
  updateSingleClock(now, "PT", dom.pstTime, dom.pstDate, dom.pstZoneLabel, dom.pstClockCard);
  updateOffsetPill(now);
  highlightCurrentChartRow();
}

function formatMinutesLabel(totalMinutes) {
  const wrapped = ((totalMinutes % 1440) + 1440) % 1440;
  const hour24 = Math.floor(wrapped / 60);
  const minute = wrapped % 60;
  const twelveHour = to12Hour(hour24);
  return `${pad(twelveHour.hour)}:${pad(minute)} ${twelveHour.ampm}`;
}

function buildSearchText(totalMinutes) {
  const wrapped = ((totalMinutes % 1440) + 1440) % 1440;
  const hour24 = Math.floor(wrapped / 60);
  const minute = wrapped % 60;
  const twelveHour = to12Hour(hour24);
  const ampm = twelveHour.ampm.toLowerCase();
  const tokens = [
    `${hour24}:${pad(minute)}`,
    `${pad(hour24)}:${pad(minute)}`,
    `${twelveHour.hour}:${pad(minute)}${ampm}`,
    `${pad(twelveHour.hour)}:${pad(minute)}${ampm}`,
    `${twelveHour.hour}${pad(minute)}${ampm}`,
    `${pad(twelveHour.hour)}${pad(minute)}${ampm}`,
  ];

  if (minute === 0) {
    tokens.push(`${twelveHour.hour}${ampm}`, `${pad(twelveHour.hour)}${ampm}`);
  }

  return tokens
    .map((token) => token.toLowerCase().replace(/[\s:]/g, ""))
    .join(" ");
}

function buildChart() {
  const fragment = document.createDocumentFragment();
  dom.chartBody.innerHTML = "";
  chartRows = [];

  for (let minutes = 0; minutes < 1440; minutes += 30) {
    const ptMinutes = minutes - 180;
    const dayOffset = ptMinutes < 0 ? -1 : ptMinutes >= 1440 ? 1 : 0;
    const tr = document.createElement("tr");
    tr.dataset.etMinutes = String(minutes);
    tr.dataset.search = buildSearchText(minutes);

    if (minutes < 360 || minutes > 1380) {
      tr.classList.add("is-off-hours");
    }

    const etCell = document.createElement("td");
    etCell.className = "table-time";
    etCell.textContent = formatMinutesLabel(minutes);

    const ptCell = document.createElement("td");
    ptCell.className = "table-time";
    ptCell.textContent = formatMinutesLabel(ptMinutes);

    const noteCell = document.createElement("td");
    noteCell.className = `table-note${dayOffset !== 0 ? " is-negative" : ""}`;
    noteCell.textContent =
      dayOffset < 0 ? "Previous day" : dayOffset > 0 ? "Next day" : "Same day";

    const copyTextValue = `${formatMinutesLabel(minutes)} ET = ${formatMinutesLabel(
      ptMinutes,
    )} PT${dayOffset !== 0 ? ` (${noteCell.textContent})` : ""}`;

    tr.append(etCell, ptCell, noteCell);
    tr.addEventListener("click", () => {
      copyText(copyTextValue, "Copied row mapping");
    });

    fragment.appendChild(tr);
    chartRows.push(tr);
  }

  dom.chartBody.appendChild(fragment);
  highlightCurrentChartRow();
}

function highlightCurrentChartRow() {
  if (!chartRows.length) {
    return;
  }

  const parts = getZoneParts(new Date(), ZONES.ET.timeZone);
  const slotMinutes = parts.hour * 60 + Math.floor(parts.minute / 30) * 30;

  chartRows.forEach((row) => {
    row.classList.toggle("is-current", Number(row.dataset.etMinutes) === slotMinutes);
  });
}

function filterChartRows() {
  const query = dom.chartSearch.value.toLowerCase().replace(/[\s:]/g, "");
  let firstMatch = null;

  chartRows.forEach((row) => {
    const isMatch = !query || row.dataset.search.includes(query);
    row.hidden = !isMatch;
    row.classList.toggle("is-match", Boolean(query) && isMatch);
    if (!firstMatch && isMatch) {
      firstMatch = row;
    }
  });

  if (query && firstMatch) {
    firstMatch.scrollIntoView({ block: "nearest" });
  }
}

function isWithinWorkHours(date, zone) {
  const parts = getZoneParts(date, zone.timeZone);
  const minutes = parts.hour * 60 + parts.minute;
  return minutes >= 9 * 60 && minutes <= 17 * 60;
}

function getPlannerDate(minutes) {
  const todayEt = getTodayInZone(ZONES.ET.timeZone);
  return zonedTimeToUtc(
    {
      ...todayEt,
      hour: Math.floor(minutes / 60),
      minute: minutes % 60,
      second: 0,
    },
    ZONES.ET.timeZone,
  );
}

function workStateLabel(date, zone) {
  return isWithinWorkHours(date, zone) ? "Within working hours" : "Outside working hours";
}

function setMeetingCardState(card, isActive) {
  if (!card) {
    return;
  }

  card.classList.toggle("is-active", isActive);
  card.classList.toggle("is-muted", !isActive);
}

function getInviteCopy(date) {
  const dateLabel = formatDate(date, ZONES.ET.timeZone);
  const segments = [
    `Meeting · ${dateLabel}`,
    `${formatTime(date, ZONES.ET.timeZone)} ET`,
    `${formatTime(date, ZONES.PT.timeZone)} PT`,
  ];

  if (state.showThirdZone) {
    segments.push(`${formatTime(date, ZONES.CT.timeZone)} CT`);
  }

  return segments.join(" / ");
}

function updatePlanner() {
  const selectedMinutes = Number(dom.plannerRange.value);
  const date = getPlannerDate(selectedMinutes);
  const etTime = formatTime(date, ZONES.ET.timeZone);
  const ptTime = formatTime(date, ZONES.PT.timeZone);
  const ctTime = formatTime(date, ZONES.CT.timeZone);
  const etWorking = isWithinWorkHours(date, ZONES.ET);
  const ptWorking = isWithinWorkHours(date, ZONES.PT);
  const ctWorking = isWithinWorkHours(date, ZONES.CT);

  dom.plannerInlineTime.textContent = `${etTime} ET`;
  dom.plannerEtTime.textContent = etTime;
  dom.plannerPtTime.textContent = ptTime;
  dom.plannerCtTime.textContent = ctTime;
  dom.plannerEtState.textContent = etWorking ? "Within working hours" : "Outside working hours";
  dom.plannerPtState.textContent = ptWorking ? "Within working hours" : "Outside working hours";
  dom.plannerCtState.textContent = ctWorking ? "Within working hours" : "Outside working hours";
  setMeetingCardState(dom.plannerEtCard, etWorking);
  setMeetingCardState(dom.plannerPtCard, ptWorking);
  setMeetingCardState(dom.plannerThirdCard, ctWorking);
  dom.copyInvite.dataset.copy = getInviteCopy(date);
}

function buildPlannerSlots() {
  const fragment = document.createDocumentFragment();
  dom.plannerBestSlots.innerHTML = "";

  for (let minutes = 12 * 60; minutes <= 17 * 60; minutes += 60) {
    const date = getPlannerDate(minutes);
    const item = document.createElement("button");
    item.type = "button";
    item.className = "slot-item";
    item.innerHTML = `
      <span>${formatTime(date, ZONES.ET.timeZone)} ET = ${formatTime(date, ZONES.PT.timeZone)} PT</span>
      <span class="slot-copy">Click to copy</span>
    `;

    item.addEventListener("click", () => {
      copyText(
        `${formatTime(date, ZONES.ET.timeZone)} ET = ${formatTime(date, ZONES.PT.timeZone)} PT`,
        "Copied recommended slot",
      );
    });

    fragment.appendChild(item);
  }

  dom.plannerBestSlots.appendChild(fragment);
}

function bindEvents() {
  dom.ampmGroup.addEventListener("click", (event) => {
    const button = event.target.closest("button");

    if (!button) {
      return;
    }

    state.ampm = button.dataset.ampm;
    updateConverter();
  });

  dom.directionGroup.addEventListener("click", (event) => {
    const button = event.target.closest("button");

    if (!button) {
      return;
    }

    state.direction = button.dataset.direction;
    updateConverter();
  });

  [dom.converterHour, dom.converterMinute].forEach((input, index) => {
    const min = index === 0 ? 1 : 0;
    const max = index === 0 ? 12 : 59;

    input.addEventListener("input", () => {
      input.value = input.value.replace(/\D/g, "").slice(0, 2);
      updateConverter();
    });

    input.addEventListener("blur", () => {
      normalizeDigitsInput(input, min, max);
      updateConverter();
    });
  });

  dom.converterDate.addEventListener("change", updateConverter);
  dom.nowButton.addEventListener("click", setConverterToNow);

  dom.copyConversion.addEventListener("click", () => {
    copyText(dom.copyConversion.dataset.copy, "Copied conversion result");
  });

  dom.estClockCard.addEventListener("click", () => {
    copyText(dom.estClockCard.dataset.copy, "Copied current ET time");
  });

  dom.pstClockCard.addEventListener("click", () => {
    copyText(dom.pstClockCard.dataset.copy, "Copied current PT time");
  });

  dom.copyEst.addEventListener("click", () => {
    copyText(dom.estClockCard.dataset.copy, "Copied current ET time");
  });

  dom.copyPst.addEventListener("click", () => {
    copyText(dom.pstClockCard.dataset.copy, "Copied current PT time");
  });

  dom.chartSearch.addEventListener("input", filterChartRows);
  dom.plannerRange.addEventListener("input", updatePlanner);

  dom.copyInvite.addEventListener("click", () => {
    copyText(dom.copyInvite.dataset.copy, "Copied invite line");
  });

  dom.toggleThirdZone.addEventListener("click", () => {
    state.showThirdZone = !state.showThirdZone;
    dom.plannerThirdCard.classList.toggle("is-hidden", !state.showThirdZone);
    dom.toggleThirdZone.textContent = state.showThirdZone
      ? "Remove CST zone"
      : "Add CST zone";
    updatePlanner();
  });
}

function init() {
  buildChart();
  buildPlannerSlots();
  bindEvents();
  setConverterToNow();
  updateClocks();
  updatePlanner();
  setInterval(updateClocks, 1000);
}

init();
