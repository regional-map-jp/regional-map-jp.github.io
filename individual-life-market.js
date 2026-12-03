(() => {
  const launch = document.createElement('button');
  launch.type = 'button';
  launch.textContent = '個人生保マーケット分析';
  launch.setAttribute('aria-controls', 'individual-life-market');
  launch.setAttribute('aria-expanded', 'false');
  const header = document.querySelector('header');
  document.getElementById('app-version').before(launch);

  const panel = document.createElement('section');
  panel.id = 'individual-life-market';
  panel.hidden = true;
  panel.style.padding = '12px';
  panel.setAttribute('aria-labelledby', 'individual-life-market-title');
  panel.innerHTML = `
    <h2 id="individual-life-market-title" tabindex="-1">個人生保マーケット分析</h2>
    <button type="button">閉じる</button>
    <p>生命保険協会加盟会社の個人保険。新契約は2025年度（転換後契約を除く）、保有契約は2025年度末。営業拠点数は地図に登録されたAS・ADISの拠点です。</p>
    <p>契約件数は原表の万件単位です。1,000世帯あたりの新契約件数は都道府県・全国では原表の世帯あたり件数を換算し、12エリアでは公表された件数・世帯数の合計から概算します。原表の公表単位での端数処理により、地域を足し上げた値と全国の公表値には差があります。</p>
    <p>出典　生命保険協会「生命保険の動向（2026年版）」
      <a href="https://www.seiho.or.jp/data/statistics/trend/pdf/all_2026.pdf#page=15">図表22 新契約</a>・
      <a href="https://www.seiho.or.jp/data/statistics/trend/pdf/all_2026.pdf#page=16">図表23 保有契約</a>
    </p>
    <label>集計単位
      <select id="individual-life-mode">
        <option value="prefectures">都道府県別</option>
        <option value="areas">12エリア別</option>
      </select>
    </label>
    <label>並び順
      <select id="individual-life-sort">
        <option value="newContracts10k">新契約件数が多い順</option>
        <option value="newPer1000">1,000世帯あたり新契約件数が多い順</option>
      </select>
    </label>
    <button type="button" id="individual-life-export" disabled>Excel出力</button>
    <p role="status"></p>
    <div style="overflow-x:auto">
      <table hidden style="white-space:nowrap">
        <thead><tr>
          <th scope="col">地域</th><th scope="col">新契約（万件）</th>
          <th scope="col">保有契約（万件）</th><th scope="col">1,000世帯あたり新契約（件）</th>
          <th scope="col">AS・ADIS営業拠点</th>
        </tr></thead>
        <tbody></tbody><tfoot></tfoot>
      </table>
    </div>`;
  header.after(panel);

  const heading = panel.querySelector('h2');
  const mode = panel.querySelector('#individual-life-mode');
  const order = panel.querySelector('#individual-life-sort');
  const exportButton = panel.querySelector('#individual-life-export');
  const status = panel.querySelector('[role="status"]');
  const table = panel.querySelector('table');
  const format = new Intl.NumberFormat('ja-JP', { maximumFractionDigits: 1 });
  let data;
  let loading = false;

  function rowFor(region) {
    const row = document.createElement('tr');
    const name = document.createElement('th');
    name.scope = 'row';
    name.textContent = region.name;
    row.append(name);
    for (const number of [region.newContracts10k, region.heldContracts10k, region.newPer1000, region.branches]) {
      row.insertCell().textContent = format.format(number);
    }
    return row;
  }

  function summarizeArea(name, regions) {
    const area = { name };
    for (const key of ['newContracts10k', 'heldContracts10k', 'households10k', 'branches']) {
      area[key] = regions.reduce((sum, region) => sum + region[key], 0);
    }
    area.newPer1000 = 1000 * area.newContracts10k / area.households10k;
    return area;
  }

  function render() {
    if (!data) return;
    const key = order.value;
    const rows = data[mode.value].slice().sort((a, b) => b[key] - a[key]);
    table.tBodies[0].replaceChildren(...rows.map(rowFor));
    table.tFoot.replaceChildren(rowFor(data.national));
    table.hidden = false;
  }

  mode.addEventListener('change', render);
  order.addEventListener('change', render);
  exportButton.addEventListener('click', () => {
    const modeLabel = mode.selectedOptions[0].textContent;
    const results = Array.from(table.rows, (row) =>
      Array.from(row.cells, (cell) => cell.textContent)
    );
    const notes = [
      ['項目', '内容'],
      ['集計単位', modeLabel],
      ['並び順', order.selectedOptions[0].textContent],
      ['対象', '生命保険協会加盟会社の個人保険'],
      ['新契約', data.fiscalYear + '年度（転換後契約を除く）'],
      ['保有契約', data.fiscalYear + '年度末'],
      ['出典', '生命保険協会「生命保険の動向（2026年版）」図表22・23'],
      ['新契約の原表', data.source + '#page=15'],
      ['保有契約の原表', data.source + '#page=16'],
      ['都道府県・全国の1,000世帯あたり新契約', '原表の1世帯あたり新契約件数を1,000倍'],
      ['12エリアの1,000世帯あたり新契約', '公表新契約件数（万件）の合計 ÷ 公表世帯数（万世帯）の合計 × 1,000。端数処理済みの公表値を使った概算。'],
      ['全国値', '原表の公表全国値。端数処理により地域の足し上げとは差が出ます。'],
      ['営業拠点数', '地図に登録されたAS・ADISの営業拠点数'],
    ];
    downloadWorkbook(
      `個人生保マーケット分析_${data.fiscalYear}年度_${modeLabel}`,
      [results, notes],
      [modeLabel, '集計条件・出典']
    );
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
        ['individual-life-market-2025.json', 'branches.json'].map(async (path) => {
          const response = await fetch(path);
          if (!response.ok) throw new Error(path);
          return response.json();
        })
      );
      const prefectures = market.prefectures.map((row) => ({ ...row, branches: 0 }));
      for (const branch of branches) {
        if (branch.type !== '営業拠点' || !['AS', 'ADIS'].includes(branch.company)) continue;
        const prefecture = prefectures.find(({ name }) => branch.address.startsWith(name));
        if (!prefecture) throw new Error('都道府県を特定できない営業拠点');
        prefecture.branches++;
      }
      const byCode = new Map(prefectures.map((row) => [row.code, row]));
      const areas = Object.entries(marketAreaPrefectureCodes).map(([name, codes]) =>
        summarizeArea(name + 'エリア', codes.map((code) => byCode.get(code)))
      );
      const national = { ...market.national, branches: prefectures.reduce((sum, row) => sum + row.branches, 0) };
      const { fiscalYear, source } = market;
      data = { prefectures, areas, national, fiscalYear, source };
      render();
      exportButton.disabled = false;
      status.textContent = '';
    } catch {
      data = undefined;
      status.textContent = '集計データを読み込めませんでした。個人生保マーケット分析ボタンで再試行できます。';
    } finally {
      loading = false;
    }
  });
})();
