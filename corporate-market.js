(() => {
  const launch = document.createElement('button');
  launch.type = 'button';
  launch.textContent = '法人潜在市場分析';
  launch.setAttribute('aria-expanded', 'false');
  launch.setAttribute('aria-controls', 'corporate-market');
  document.getElementById('app-version').before(launch);

  const panel = document.createElement('section');
  panel.id = 'corporate-market';
  panel.hidden = true;
  panel.style.padding = '12px';
  panel.setAttribute('aria-labelledby', 'corporate-market-title');
  panel.innerHTML = `
    <h2 id="corporate-market-title" tabindex="-1">法人潜在市場分析</h2>
    <button type="button">閉じる</button>
    <p>2021年6月時点の民営法人（会社・会社以外の法人）の事業所と、地図に登録されたAS・ADISの営業拠点を比較します。</p>
    <p>事業所数と従業者数は選択した業種で集計します。営業拠点数は地域内の全登録営業拠点です。拠点あたり事業所数は、この営業拠点数で割った参考値です。</p>
    <p>出典　令和3年経済センサス‐活動調査
      <a href="https://www.e-stat.go.jp/dbview?sid=0004005641">第1-2表（全業種）</a>・
      <a href="https://www.e-stat.go.jp/dbview?sid=0004005650">第2-1表（業種別）</a>
    </p>
    <label>集計単位
      <select id="corporate-market-mode">
        <option value="prefectures">都道府県別</option>
        <option value="areas">12エリア別</option>
      </select>
    </label>
    <label>業種
      <select id="corporate-market-industry" disabled>
        <option value="">全業種</option>
      </select>
    </label>
    <label>並び順
      <select id="corporate-market-sort">
        <option value="establishments">法人事業所数が多い順</option>
        <option value="employees">従業者数が多い順</option>
        <option value="perBranch">拠点あたり事業所数が多い順</option>
      </select>
    </label>
    <button type="button" id="corporate-market-export" disabled>Excel出力</button>
    <p role="status"></p>
    <div style="overflow-x:auto">
      <table hidden style="white-space:nowrap">
        <thead><tr>
          <th scope="col">地域</th><th scope="col">法人事業所数</th>
          <th scope="col">従業者数</th><th scope="col">AS営業拠点</th>
          <th scope="col">ADIS営業拠点</th><th scope="col">営業拠点合計</th>
          <th scope="col">拠点あたり事業所数</th>
        </tr></thead>
        <tbody></tbody><tfoot></tfoot>
      </table>
    </div>`;
  document.querySelector('header').after(panel);

  const heading = panel.querySelector('h2');
  const mode = panel.querySelector('#corporate-market-mode');
  const industry = panel.querySelector('#corporate-market-industry');
  const sort = panel.querySelector('#corporate-market-sort');
  const exportButton = panel.querySelector('#corporate-market-export');
  const status = panel.querySelector('[role="status"]');
  const table = panel.querySelector('table');
  const format = new Intl.NumberFormat('ja-JP', { maximumFractionDigits: 1 });
  let data;
  let loading = false;
  const expanded = new Set();
  const style = document.createElement('style');
  style.textContent = '#corporate-market th:first-child{position:sticky;left:0;background:#161b22;z-index:1;text-align:left} #corporate-market .region-toggle{font:inherit;color:inherit;background:transparent;border:0;padding:6px 4px;cursor:pointer;text-align:left} #corporate-market .pref-child th{padding-left:20px;background:#24313a} #corporate-market .pref-child td{background:#24313a}';
  panel.append(style);

  function makeRow(row) {
    const tr = document.createElement('tr');
    const name = document.createElement('th');
    name.scope = 'row';
    name.textContent = row.name;
    tr.append(name);
    for (const value of [row.establishments, row.employees, row.AS, row.ADIS, row.branches, row.perBranch]) {
      const cell = tr.insertCell();
      cell.textContent = value === null ? '算出対象外' : format.format(value);
    }
    return tr;
  }

  function withRatio(row) {
    const branches = row.AS + row.ADIS;
    return { ...row, branches, perBranch: branches ? row.establishments / branches : null };
  }

  function summarize(name, regions) {
    const totals = { name };
    for (const key of ['establishments', 'employees', 'AS', 'ADIS']) {
      totals[key] = regions.reduce((sum, row) => sum + row[key], 0);
    }
    return withRatio(totals);
  }

  function render() {
    if (!data) return;
    const selected = data.industries.get(industry.value);
    const prefectures = selected ? data.prefectures.map((row) => {
      const [establishments, employees] = selected.prefectures[row.code];
      return withRatio({ ...row, establishments, employees });
    }) : data.prefectures;
    let regions = prefectures;
    const children = new Map();
    if (mode.value === 'areas') {
      const byCode = new Map(prefectures.map((row) => [row.code, row]));
      regions = Object.entries(marketAreaPrefectureCodes).map(([name, codes]) =>
        { const members = codes.map((code) => byCode.get(code)); const label = name + 'エリア'; children.set(label, members); return summarize(label, members); }
      );
    }
    const key = sort.value;
    const sorted = regions.slice().sort((a, b) => (b[key] ?? -1) - (a[key] ?? -1));
    const rows = [];
    for (const region of sorted) {
      const tr = makeRow(region);
      const members = children.get(region.name);
      if (members) {
        const button = document.createElement('button');
        button.type = 'button';
        button.className = 'region-toggle';
        button.textContent = (expanded.has(region.name) ? '▼ ' : '▶ ') + region.name;
        button.setAttribute('aria-expanded', String(expanded.has(region.name)));
        button.onclick = () => { if (expanded.has(region.name)) expanded.delete(region.name); else expanded.add(region.name); render(); };
        tr.cells[0].replaceChildren(button);
        rows.push(tr);
        if (expanded.has(region.name)) {
          for (const member of members.slice().sort((a,b)=>(b[key] ?? -1)-(a[key] ?? -1))) {
            const child = makeRow(member);
            child.className = 'pref-child';
            const link = document.createElement('button');
            link.type = 'button';
            link.className = 'region-toggle';
            link.textContent = member.name;
            link.onclick = () => {
              const select = document.getElementById('pref');
              const option = Array.from(select.options).find(o=>o.textContent===member.name);
              if(option){select.value=option.value;select.dispatchEvent(new Event('change',{bubbles:true}));document.getElementById('map').scrollIntoView({block:'start'});}
            };
            child.cells[0].replaceChildren(link);
            rows.push(child);
          }
        }
      } else rows.push(tr);
    }
    table.tBodies[0].replaceChildren(...rows);
    table.tFoot.replaceChildren(makeRow(summarize('全国', prefectures)));
    table.hidden = false;
  }

  mode.addEventListener('change', render);
  industry.addEventListener('change', render);
  sort.addEventListener('change', render);
  exportButton.addEventListener('click', () => {
    const modeLabel = mode.selectedOptions[0].textContent;
    const industryLabel = industry.selectedOptions[0].textContent;
    const results = Array.from(table.rows).filter(row => !row.classList.contains('pref-child')).map((row) =>
      Array.from(row.cells, (cell) => cell.textContent.replace(/^[▼▶] /, ''))
    );
    const notes = [
      ['項目', '内容'],
      ['業種', industryLabel],
      ['集計単位', modeLabel],
      ['並び順', sort.selectedOptions[0].textContent],
      ['調査時点', data.date],
      ['統計出典', '令和3年経済センサス‐活動調査 ' + (industry.value ? '第2-1表' : '第1-2表')],
      ['出典URL', industry.value ? data.industrySource : data.source],
      ['対象', '民営法人の事業所（会社・会社以外の法人）'],
      ['営業拠点数', '地図に登録された各地域のAS・ADISの全営業拠点'],
      ['拠点あたり事業所数', '対象業種の法人事業所数 ÷ 地域内の全登録営業拠点数'],
    ];
    const fileName = `法人潜在市場分析_${industryLabel}_${modeLabel}`.replace(/[\\/:*?"<>|]/g, '_');
    downloadWorkbook(fileName, [results, notes], [modeLabel, '集計条件・出典']);
  });
  panel.querySelector('button').addEventListener('click', () => {
    panel.hidden = true;
    launch.setAttribute('aria-expanded', 'false');
    launch.focus();
  });

  launch.addEventListener('click', async () => {
    panel.hidden = false;
    launch.setAttribute('aria-expanded', 'true');
    heading.focus();
    if (data || loading) return;
    loading = true;
    status.textContent = '集計データを読み込み中';
    try {
      const [market, branches] = await Promise.all(
        ['corporate-market-2021.json', 'branches.json'].map(async (path) => {
          const response = await fetch(path);
          if (!response.ok) throw new Error(path);
          return response.json();
        })
      );
      const counts = new Map(market.prefectures.map(({ name }) => [name, { AS: 0, ADIS: 0 }]));
      for (const branch of branches) {
        if (branch.type !== '営業拠点' || !['AS', 'ADIS'].includes(branch.company)) continue;
        const prefecture = market.prefectures.find(({ name }) => branch.address.startsWith(name));
        if (!prefecture) throw new Error('都道府県を特定できない営業拠点');
        counts.get(prefecture.name)[branch.company] += 1;
      }
      const prefectures = market.prefectures.map((row) => withRatio({ ...row, ...counts.get(row.name) }));
      const industries = new Map(market.industries.map((item) => [item.code, item]));
      const { date, source, industrySource } = market;
      data = { prefectures, industries, date, source, industrySource };
      render();
      industry.append(...market.industries.map(({ name, code }) => new Option(name, code)));
      industry.disabled = false;
      exportButton.disabled = false;
      status.textContent = '';
    } catch {
      data = undefined;
      status.textContent = '集計データを読み込めませんでした。法人潜在市場分析ボタンで再試行できます。';
    } finally {
      loading = false;
    }
  });
})();
