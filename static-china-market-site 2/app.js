const statusText = {
  yes: "有",
  no: "没有/未见",
  unknown: "待核对",
  ok: "暂未见明显问题",
  warn: "有争议/需持续核对",
  risk: "有明显红旗",
  leader: "国内或全球头部",
  strong: "较强",
  weak: "偏弱",
  stable: "稳定增长",
  volatile: "波动较大",
  verified: "已核对",
  partial: "部分核对",
  unverified: "未核对",
  primary: "一手来源",
  mixed: "混合来源",
  weak_source: "二手为主"
};

const updateStorageKey = "china-market-company-updates-v1";

const qualityText = {
  excellent: "优秀",
  good: "较好",
  moderate: "中等",
  weak: "偏弱",
  high: "高",
  solid: "稳健",
  stable: "稳健",
  strong: "强",
  steady: "稳定",
  low: "低",
  medium: "中",
  cyclical: "周期",
  volatile: "波动",
  leveraged: "偏高",
  unknown: "待核对"
};

const statusClass = {
  yes: "tag-ok",
  no: "tag-unknown",
  unknown: "tag-unknown",
  ok: "tag-ok",
  warn: "tag-warn",
  risk: "tag-risk",
  leader: "tag-ok",
  strong: "tag-ok",
  weak: "tag-warn",
  stable: "tag-ok",
  volatile: "tag-warn",
  verified: "tag-ok",
  partial: "tag-warn",
  unverified: "tag-unknown",
  primary: "tag-ok",
  mixed: "tag-warn",
  weak_source: "tag-risk"
};

let companies = [];
let baseCompanies = [];
let selectedId = null;
let activeQuery = "";

const elements = {
  input: document.querySelector("#searchInput"),
  clear: document.querySelector("#clearButton"),
  results: document.querySelector("#results"),
  detail: document.querySelector("#detailPanel"),
  resultHint: document.querySelector("#resultHint"),
  totalCount: document.querySelector("#totalCount"),
  priorityCount: document.querySelector("#priorityCount"),
  buybackCount: document.querySelector("#buybackCount"),
  exportButton: document.querySelector("#exportButton"),
  clearUpdatesButton: document.querySelector("#clearUpdatesButton"),
  toast: document.querySelector("#toast")
};

function scoreCompany(company) {
  let score = 32;
  const add = (map, key) => {
    score += map[company[key]] || 0;
  };

  add({ excellent: 11, good: 7, moderate: 2, weak: -7 }, "businessQuality");
  add({ high: 8, solid: 5, cyclical: 1, weak: -6 }, "profitability");
  add({ strong: 8, good: 5, moderate: 2, weak: -6 }, "moat");
  add({ strong: 6, stable: 4, leveraged: -6, weak: -8 }, "balanceSheet");
  add({ high: 6, steady: 4, low: 0, unknown: 0 }, "shareholderReturn");
  add({ good: 5, moderate: 2, weak: -4, unknown: 0 }, "growthVisibility");

  if (company.buyback === "yes") score += 3;
  if (company.shareholderStability === "ok") score += 4;
  if (company.shareholderStability === "warn") score -= 5;
  if (company.shareholderStability === "risk") score -= 16;
  if (company.leadership === "leader") score += 5;
  if (company.brand === "strong") score += 4;
  if (company.brand === "weak") score -= 4;
  if (company.integrity === "ok") score += 5;
  if (company.integrity === "warn") score -= 8;
  if (company.integrity === "risk") score -= 22;
  if (company.cashFlow === "stable") score += 6;
  if (company.cashFlow === "warn") score -= 3;
  if (company.cashFlow === "volatile") score -= 8;

  add({ low: 2, medium: -3, high: -9, unknown: -2 }, "valuationRisk");
  add({ low: 2, medium: -2, high: -8, unknown: 0 }, "cyclicality");
  add({ primary: 3, mixed: 1, weak_source: -7 }, "sourceQuality");
  add({ verified: 3, partial: 0, unverified: -6 }, "verificationStatus");

  return Math.max(0, Math.min(95, score));
}

function recommendation(company) {
  const score = scoreCompany(company);
  if (company.integrity === "risk" || company.shareholderStability === "risk") return "先回避";
  if (score >= 88) return "核心观察";
  if (score >= 76) return "值得继续看";
  if (score >= 62) return "等确认";
  return "优先级较低";
}

function recommendationClass(text) {
  if (text === "核心观察" || text === "值得继续看") return "tag-ok";
  if (text === "等确认") return "tag-warn";
  if (text === "先回避") return "tag-risk";
  return "tag-unknown";
}

function governanceStatus(company) {
  if (company.integrity === "risk" || company.shareholderStability === "risk") {
    return { text: "红旗", className: "tag-risk" };
  }
  if (company.integrity === "warn" || company.shareholderStability === "warn") {
    return { text: "需持续核对", className: "tag-warn" };
  }
  if (company.integrity === "ok" && company.shareholderStability === "ok") {
    return { text: "暂未见明显问题", className: "tag-ok" };
  }
  return { text: "待核对", className: "tag-unknown" };
}

function riskLine(company) {
  const lines = [];
  if (company.watchGroup) lines.push(company.watchGroup);
  if (company.valuationRisk === "high") lines.push("估值风险需单独核");
  if (company.cyclicality === "high") lines.push("周期性较强");
  if (company.shareholderStability === "risk") lines.push("股东稳定性有红旗");
  if (company.integrity === "risk") lines.push("管理层/实控人诚信风险高");
  if (company.cashFlow === "stable") lines.push("现金流方向偏稳");
  if (lines.length === 0) lines.push("信息还不够，先补官方口径");
  return lines.join("；");
}

function decorateCompany(company) {
  const score = scoreCompany(company);
  const reco = recommendation(company);
  return {
    ...company,
    score,
    recommendation: reco,
    recommendationClass: recommendationClass(reco),
    governance: governanceStatus(company),
    riskLine: riskLine(company)
  };
}

function loadUpdates() {
  try {
    return JSON.parse(localStorage.getItem(updateStorageKey) || "{}");
  } catch (error) {
    return {};
  }
}

function saveUpdate(id, patch) {
  const updates = loadUpdates();
  updates[id] = {
    ...(updates[id] || {}),
    ...patch,
    localUpdatedAt: new Date().toISOString().slice(0, 10)
  };
  localStorage.setItem(updateStorageKey, JSON.stringify(updates));
}

function clearUpdates() {
  localStorage.removeItem(updateStorageKey);
}

function applyLocalUpdates(items) {
  const updates = loadUpdates();
  return items.map((company) => ({
    ...company,
    ...(updates[company.id] || {}),
    sources: {
      ...(company.sources || {}),
      ...((updates[company.id] && updates[company.id].sources) || {})
    },
    executiveProfile: {
      ...(company.executiveProfile || {}),
      ...((updates[company.id] && updates[company.id].executiveProfile) || {})
    }
  }));
}

function refreshCompanies() {
  companies = applyLocalUpdates(baseCompanies).map(decorateCompany).sort((a, b) => b.score - a.score);
  elements.totalCount.textContent = companies.length;
  elements.priorityCount.textContent = companies.filter((company) => ["核心观察", "值得继续看"].includes(company.recommendation)).length;
  elements.buybackCount.textContent = companies.filter((company) => company.market === "A股" && company.watchGroup === "好A股观察池").length;
}

function listItems(items) {
  const safeItems = Array.isArray(items) ? items.filter(Boolean) : [];
  if (safeItems.length === 0) return `<div class="note-text">待补充。</div>`;
  return `<ul class="info-list">${safeItems.map((item) => `<li>${escapeHtml(item)}</li>`).join("")}</ul>`;
}

function qualityMetric(title, value, note) {
  let className = "tag-unknown";
  if (value) className = "tag-ok";
  if (["估值风险", "周期性"].includes(title)) {
    className = value === "high" ? "tag-warn" : value === "medium" ? "tag-warn" : "tag-ok";
  }
  if (["weak", "leveraged", "volatile"].includes(value)) className = "tag-risk";
  return `
    <div class="metric">
      <div class="metric-title">${escapeHtml(title)}</div>
      ${tag(qualityText[value] || statusText[value] || "待核对", className)}
      <div class="metric-note">${escapeHtml(note)}</div>
    </div>
  `;
}

function tag(text, className) {
  return `<span class="tag ${className || "tag-unknown"}">${escapeHtml(text || "待核对")}</span>`;
}

function escapeHtml(value) {
  return String(value || "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#039;");
}

function metric(company, title, key, note) {
  return `
    <div class="metric">
      <div class="metric-title">${escapeHtml(title)}</div>
      ${tag(statusText[company[key]] || "待核对", statusClass[company[key]])}
      <div class="metric-note">${escapeHtml(note)}</div>
    </div>
  `;
}

function textMetric(title, value, fallback, note, className = "tag-unknown") {
  return `
    <div class="metric">
      <div class="metric-title">${escapeHtml(title)}</div>
      ${tag(value || fallback || "待核对", value ? className : "tag-unknown")}
      <div class="metric-note">${escapeHtml(note)}</div>
    </div>
  `;
}

function executiveLine(company) {
  const profile = company.executiveProfile || {};
  const parts = [
    profile.name,
    profile.title,
    profile.age ? `${profile.age}岁` : "",
    profile.education
  ].filter(Boolean);
  return parts.join(" · ");
}

function renderResultCard(company) {
  return `
    <button class="company-card ${company.id === selectedId ? "active" : ""}" type="button" data-id="${escapeHtml(company.id)}">
      <div class="card-top">
        <div>
          <div class="company-name">${escapeHtml(company.name)}</div>
          <div class="company-meta">${escapeHtml(company.code)} · ${escapeHtml(company.market)} · ${escapeHtml(company.sector || "未分类")}</div>
        </div>
        <div class="score"><strong>${company.score}</strong><span>分</span></div>
      </div>
      <div class="tags">
        ${tag(company.recommendation, company.recommendationClass)}
        ${company.watchGroup ? tag(company.watchGroup, "tag-ok") : ""}
        ${tag(statusText[company.verificationStatus], statusClass[company.verificationStatus])}
        ${tag(company.governance.text, company.governance.className)}
      </div>
      <div class="thesis">${escapeHtml(company.thesis)}</div>
      <div class="card-footer">
        <span>${escapeHtml(company.riskLine)}</span>
        <span>查看详情</span>
      </div>
    </button>
  `;
}

function renderResults() {
  const query = elements.input.value.trim().toLowerCase();
  activeQuery = query;
  const goodAshareQueries = ["好的a股", "好a股", "优质a股", "a股", "ashare", "好股"];
  const highDividendQueries = ["高分红", "分红", "股息"];
  const results = query
    ? companies.filter((company) => {
        const haystack = [
          company.name,
          company.code,
          company.market,
          company.sector,
          company.watchGroup,
          company.qualityReason,
          company.recentBuybackSummary,
          company.recentDropSummary,
          company.shareholderConflict,
          company.leadershipDetail,
          company.brandAssessment,
          company.executiveIntegrity,
          company.cashFlowAssessment,
          company.executiveProfile && company.executiveProfile.name,
          company.executiveProfile && company.executiveProfile.education,
          ...(company.aliases || []),
          ...(company.financialFocus || []),
          ...(company.watchTriggers || [])
        ].join(" ").toLowerCase();
        if (goodAshareQueries.includes(query)) return company.market === "A股" && company.watchGroup === "好A股观察池";
        if (highDividendQueries.includes(query)) return company.market === "A股" && company.shareholderReturn === "high";
        return haystack.includes(query);
      })
    : [];

  elements.resultHint.textContent = query ? `匹配 ${results.length} 家，分数按质量、风险和信息完整度排序` : "输入后显示匹配结果";

  if (!query) {
    selectedId = null;
    elements.results.innerHTML = `
      <div class="empty">
        <strong>先搜一家公司</strong>
        <span>可以直接搜“好的A股”，也可以搜白酒、家电、医疗、高分红、600519 这类关键词。</span>
      </div>
    `;
    renderDetail(null);
    return;
  }

  if (results.length === 0) {
    selectedId = null;
    elements.results.innerHTML = `
      <div class="empty">
        <strong>没有找到匹配结果</strong>
        <span>换公司名、A 股代码、行业词，或点上方“好 A 股观察池”。</span>
      </div>
    `;
    renderDetail(null);
    return;
  }

  if (!results.some((company) => company.id === selectedId)) {
    selectedId = results[0].id;
  }

  elements.results.innerHTML = results.map(renderResultCard).join("");
  renderDetail(companies.find((company) => company.id === selectedId));
}

function option(value, label, current) {
  return `<option value="${escapeHtml(value)}" ${current === value ? "selected" : ""}>${escapeHtml(label)}</option>`;
}

function selectField(name, label, current, options) {
  return `
    <div class="field">
      <label for="${escapeHtml(name)}">${escapeHtml(label)}</label>
      <select id="${escapeHtml(name)}" name="${escapeHtml(name)}">
        ${options.map(([value, text]) => option(value, text, current || "unknown")).join("")}
      </select>
    </div>
  `;
}

function inputField(name, label, value, placeholder = "") {
  return `
    <div class="field">
      <label for="${escapeHtml(name)}">${escapeHtml(label)}</label>
      <input id="${escapeHtml(name)}" name="${escapeHtml(name)}" value="${escapeHtml(value || "")}" placeholder="${escapeHtml(placeholder)}">
    </div>
  `;
}

function textareaField(name, label, value, placeholder = "") {
  return `
    <div class="field full">
      <label for="${escapeHtml(name)}">${escapeHtml(label)}</label>
      <textarea id="${escapeHtml(name)}" name="${escapeHtml(name)}" placeholder="${escapeHtml(placeholder)}">${escapeHtml(value || "")}</textarea>
    </div>
  `;
}

function renderUpdateForm(company) {
  const profile = company.executiveProfile || {};
  const yesNoUnknown = [["unknown", "待核对"], ["yes", "有"], ["no", "没有/未见"]];
  const okWarnRisk = [["unknown", "待核对"], ["ok", "暂未见明显问题"], ["warn", "有争议/需持续核对"], ["risk", "有明显红旗"]];
  const leadershipOptions = [["unknown", "待核对"], ["leader", "国内或全球头部"], ["strong", "细分强者"], ["warn", "二线/需核对"], ["weak", "偏弱"]];
  const brandOptions = [["unknown", "待核对"], ["strong", "较强"], ["good", "较好"], ["warn", "有争议/需核对"], ["weak", "偏弱"]];
  const cashFlowOptions = [["unknown", "待核对"], ["stable", "持续稳定增长"], ["warn", "阶段性承压"], ["volatile", "波动较大"], ["weak", "偏弱"]];

  return `
    <form class="update-form" data-id="${escapeHtml(company.id)}">
      <div class="note-title">更新本地体检记录</div>
      <div class="note-text">更新会先保存在当前浏览器。点“导出更新数据”后，可重新部署给别人看。</div>
      <div class="form-grid">
        ${selectField("buyback", "最近回购情况", company.buyback, yesNoUnknown)}
        ${selectField("drop", "最近是否大幅下跌", company.drop, yesNoUnknown)}
        ${selectField("shareholderStability", "股东是否分崩离析/散伙", company.shareholderStability, okWarnRisk)}
        ${selectField("leadership", "是否国内第一/世界第一", company.leadership, leadershipOptions)}
        ${selectField("brand", "品牌价值评估", company.brand, brandOptions)}
        ${selectField("integrity", "股东/董事长/总经理诚信", company.integrity, okWarnRisk)}
        ${selectField("cashFlow", "现金流是否稳定增长", company.cashFlow, cashFlowOptions)}
        ${inputField("lastVerified", "核对日期", company.lastVerified || company.localUpdatedAt || company.lastUpdated, "YYYY-MM-DD")}
        ${inputField("executiveName", "主要执行人姓名", profile.name, "董事长/总裁/总经理")}
        ${inputField("executiveTitle", "主要执行人职务", profile.title, "董事长 / CEO / 总经理")}
        ${inputField("executiveAge", "年龄", profile.age, "例如 56")}
        ${inputField("executiveEducation", "学历/履历", profile.education, "例如 博士 / MBA / 本科")}
        ${textareaField("recentBuybackSummary", "回购证据与备注", company.recentBuybackSummary, "公告日期、金额、进度、来源")}
        ${textareaField("recentDropSummary", "大幅下跌证据与备注", company.recentDropSummary, "跌幅区间、原因假设、是否已核对")}
        ${textareaField("shareholderConflict", "股东稳定性/散伙情况备注", company.shareholderConflict, "减持、冻结、内斗、控制权变化等")}
        ${textareaField("leadershipDetail", "第一/龙头地位证据", company.leadershipDetail, "国内第一、全球第一、细分第一的证据来源")}
        ${textareaField("brandAssessment", "品牌价值评估备注", company.brandAssessment, "品牌榜、溢价能力、消费者心智、渠道")}
        ${textareaField("executiveIntegrity", "诚信/败笔/违法/失信核对", company.executiveIntegrity, "处罚、立案、失信、财务争议、重大败笔")}
        ${textareaField("executiveProfileNote", "主要执行人年龄学历备注", profile.note, "年龄、学历、关键履历、接班风险")}
        ${textareaField("cashFlowAssessment", "现金流稳定性备注", company.cashFlowAssessment, "经营现金流、自由现金流、资本开支、分红")}
        ${textareaField("verificationNote", "总体核对备注", company.verificationNote, "哪些已核，哪些还没核")}
      </div>
      <button class="save-button" type="submit">保存本地更新</button>
    </form>
  `;
}

function renderDetail(company) {
  if (!company) {
    elements.detail.innerHTML = `
      <div class="empty detail-empty">
        <strong>选择一家公司</strong>
        <span>详情会显示体检指标、核对备注和官方资料入口。</span>
      </div>
    `;
    return;
  }

  const links = [
    ["官方资料", company.sources && company.sources.official],
    ["公告/交易所", company.sources && company.sources.exchange],
    ["治理/诚信核对", company.sources && company.sources.governance]
  ].filter((item) => item[1]);

  elements.detail.innerHTML = `
    <div class="detail-top">
      <div class="detail-title">
        <div class="company-name">${escapeHtml(company.name)}</div>
        <div class="company-meta">${escapeHtml(company.code)} · ${escapeHtml(company.market)} · ${escapeHtml(company.sector || "未分类")}</div>
      </div>
      <div class="score detail-score"><strong>${company.score}</strong><span>综合分</span></div>
    </div>
    <div class="tags" style="margin-top: 14px">
      ${tag(company.recommendation, company.recommendationClass)}
      ${company.watchGroup ? tag(company.watchGroup, "tag-ok") : ""}
      ${tag(company.governance.text, company.governance.className)}
      ${tag(statusText[company.sourceQuality], statusClass[company.sourceQuality])}
    </div>
    <p class="thesis" style="margin-top: 14px">${escapeHtml(company.thesis)}</p>
    <p class="helper" style="margin-top: 10px">${escapeHtml(company.riskLine)}</p>
    <div class="score-breakdown">
      <strong>为什么不是满分</strong>
      <div class="note-text">分数同时扣估值风险、周期性、增长能见度、外部政策和信息核对程度。好公司只是进入观察池，不等于现在价格合适。</div>
    </div>
    <div class="metric-grid">
      ${textMetric("最近回购情况", company.recentBuybackSummary, statusText[company.buyback], "核对公告日期、金额、进度和回购目的。", statusClass[company.buyback])}
      ${textMetric("最近是否大幅下跌", company.recentDropSummary, statusText[company.drop], "核对跌幅区间、触发原因和是否基本面变化。", statusClass[company.drop])}
      ${textMetric("股东是否散伙/分裂", company.shareholderConflict, statusText[company.shareholderStability], "看大股东减持、冻结、内斗、控制权变化和一致行动关系。", statusClass[company.shareholderStability])}
      ${textMetric("是否国内第一/世界第一", company.leadershipDetail, statusText[company.leadership], "必须写清是国内、全球还是细分市场第一。", statusClass[company.leadership])}
      ${textMetric("品牌价值评估", company.brandAssessment, statusText[company.brand], "看品牌榜、溢价能力、消费者心智和渠道议价能力。", statusClass[company.brand])}
      ${textMetric("诚信/败笔/违法/失信", company.executiveIntegrity, statusText[company.integrity], "核对股东、董事长、总经理、实控人的处罚、立案、失信和重大争议。", statusClass[company.integrity])}
      ${textMetric("主要执行人年龄学历", executiveLine(company), "待核对", "记录董事长/总裁/总经理的年龄、学历、关键履历和接班风险。", "tag-unknown")}
      ${textMetric("现金流是否稳定增长", company.cashFlowAssessment, statusText[company.cashFlow], "重点看经营现金流和自由现金流是否持续、是否被资本开支吞掉。", statusClass[company.cashFlow])}
      ${qualityMetric("业务质量", company.businessQuality, "看商业模式、行业地位和长期稳定性。")}
      ${qualityMetric("盈利能力", company.profitability, "看毛利率、净利率、ROE 和利润质量。")}
      ${qualityMetric("护城河", company.moat, "看品牌、技术、资源、渠道、成本或牌照。")}
      ${qualityMetric("资产负债", company.balanceSheet, "看现金、负债率、资本开支压力和偿债能力。")}
      ${qualityMetric("股东回报", company.shareholderReturn, "看分红、回购和现金分配纪律。")}
      ${qualityMetric("估值风险", company.valuationRisk, "不是估值结论，只提醒是否需要更严格安全边际。")}
      ${metric(company, "最近回购", "buyback", "看公司公告、港交所回购报表、A 股回购进展公告。")}
      ${metric(company, "最近大跌", "drop", "大跌不是结论，先确认是基本面、行业还是情绪。")}
      ${metric(company, "股东/管理层稳定性", "shareholderStability", "看股东减持、股权冻结、内斗、辞任或控制权变化。")}
      ${metric(company, "诚信与合规", "integrity", "看处罚、立案、失信、财务争议、关联交易争议。")}
      ${metric(company, "行业地位", "leadership", "是国内第一、全球第一，还是强二线，要分开写清楚。")}
      ${metric(company, "品牌价值", "brand", "优先核对品牌榜、溢价能力、消费者心智，不只看名气。")}
      ${metric(company, "现金流趋势", "cashFlow", "重点看经营现金流和自由现金流，不只看净利润。")}
      ${metric(company, "核对状态", "verificationStatus", "说明这家公司当前是已核对、部分核对还是仍未核对。")}
    </div>
    ${renderUpdateForm(company)}
    <div class="note-card">
      <div class="note-title">好公司理由</div>
      <div class="note-text">${escapeHtml(company.qualityReason || company.thesis || "待补充。")}</div>
    </div>
    <div class="note-card">
      <div class="note-title">财报重点核对</div>
      ${listItems(company.financialFocus)}
    </div>
    <div class="note-card">
      <div class="note-title">观察触发器</div>
      ${listItems(company.watchTriggers)}
    </div>
    <div class="note-card">
      <div class="note-title">主要风险</div>
      ${listItems(company.riskNotes)}
    </div>
    <div class="note-card">
      <div class="note-title">核对备注</div>
      <div class="note-text">${escapeHtml(company.verificationNote)}</div>
    </div>
    <div class="note-card">
      <div class="note-title">补充记录</div>
      <div class="note-text">${escapeHtml(company.notes)}</div>
    </div>
    <div class="links">
      ${links.map(([label, url]) => `
        <button class="copy-button" type="button" data-url="${escapeHtml(url)}">
          <span>${escapeHtml(label)}</span>
          <span>复制链接</span>
        </button>
      `).join("")}
    </div>
    <div class="link-tip">网页版本直接复制原文入口；行情、价格、政策和交易规则必须核对最新公开来源。</div>
  `;
}

async function copyText(text) {
  try {
    await navigator.clipboard.writeText(text);
    showToast("链接已复制");
  } catch (error) {
    showToast("复制失败，请长按手动复制");
  }
}

function showToast(message) {
  elements.toast.textContent = message;
  elements.toast.classList.add("show");
  window.setTimeout(() => elements.toast.classList.remove("show"), 1500);
}

function valueFromForm(form, name) {
  const field = form.elements[name];
  return field ? field.value.trim() : "";
}

function collectUpdatePatch(form) {
  return {
    buyback: valueFromForm(form, "buyback"),
    drop: valueFromForm(form, "drop"),
    shareholderStability: valueFromForm(form, "shareholderStability"),
    leadership: valueFromForm(form, "leadership"),
    brand: valueFromForm(form, "brand"),
    integrity: valueFromForm(form, "integrity"),
    cashFlow: valueFromForm(form, "cashFlow"),
    lastVerified: valueFromForm(form, "lastVerified"),
    recentBuybackSummary: valueFromForm(form, "recentBuybackSummary"),
    recentDropSummary: valueFromForm(form, "recentDropSummary"),
    shareholderConflict: valueFromForm(form, "shareholderConflict"),
    leadershipDetail: valueFromForm(form, "leadershipDetail"),
    brandAssessment: valueFromForm(form, "brandAssessment"),
    executiveIntegrity: valueFromForm(form, "executiveIntegrity"),
    cashFlowAssessment: valueFromForm(form, "cashFlowAssessment"),
    verificationNote: valueFromForm(form, "verificationNote"),
    executiveProfile: {
      name: valueFromForm(form, "executiveName"),
      title: valueFromForm(form, "executiveTitle"),
      age: valueFromForm(form, "executiveAge"),
      education: valueFromForm(form, "executiveEducation"),
      note: valueFromForm(form, "executiveProfileNote")
    }
  };
}

function exportUpdatedData() {
  const payload = {
    exportedAt: new Date().toISOString(),
    note: "本文件由中国公司体检网页导出。用于更新静态数据后重新部署，不构成买卖建议。",
    updates: loadUpdates(),
    companies
  };
  const blob = new Blob([JSON.stringify(payload, null, 2)], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = `china-market-company-updates-${new Date().toISOString().slice(0, 10)}.json`;
  link.click();
  URL.revokeObjectURL(url);
}

async function init() {
  async function fetchJson(path, fallback) {
    try {
      const response = await fetch(path);
      if (!response.ok) return fallback;
      return await response.json();
    } catch (error) {
      return fallback;
    }
  }

  const [baseResponse, aShareResponse] = await Promise.all([
    fetchJson("./companies.json", []),
    fetchJson("./a-share-watchlist.json", [])
  ]);
  const merged = [
    ...aShareResponse,
    ...baseResponse.filter((company) => !aShareResponse.some((item) => item.code === company.code || item.name === company.name))
  ];
  baseCompanies = merged;
  refreshCompanies();

  renderResults();
}

elements.input.addEventListener("input", renderResults);
elements.clear.addEventListener("click", () => {
  elements.input.value = "";
  renderResults();
  elements.input.focus();
});

document.querySelectorAll(".quick-actions button").forEach((button) => {
  button.addEventListener("click", () => {
    elements.input.value = button.dataset.query;
    renderResults();
  });
});

elements.results.addEventListener("click", (event) => {
  const card = event.target.closest(".company-card");
  if (!card) return;
  selectedId = card.dataset.id;
  renderResults();
});

elements.detail.addEventListener("click", (event) => {
  const button = event.target.closest(".copy-button");
  if (!button) return;
  copyText(button.dataset.url);
});

elements.detail.addEventListener("submit", (event) => {
  const form = event.target.closest(".update-form");
  if (!form) return;
  event.preventDefault();
  saveUpdate(form.dataset.id, collectUpdatePatch(form));
  refreshCompanies();
  selectedId = form.dataset.id;
  renderResults();
  showToast("本地更新已保存");
});

elements.exportButton.addEventListener("click", () => {
  exportUpdatedData();
  showToast("更新数据已导出");
});

elements.clearUpdatesButton.addEventListener("click", () => {
  clearUpdates();
  refreshCompanies();
  renderResults();
  showToast("本地更新已清除");
});

init().catch(() => {
  elements.results.innerHTML = `
    <div class="empty">
      <strong>数据加载失败</strong>
      <span>请刷新页面，或确认 companies.json 和 a-share-watchlist.json 已随网页一起部署。</span>
    </div>
  `;
});
