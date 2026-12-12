// Each row compares one ordered source against its own prerequisite.
// Never infer sequence across independent timers or from response completion.
export function checkOrder(stream, rows, base, options = {}) {
  const data = rows.filter(r => r && typeof r.event === 'string' && r.event);
  const isBase = r => r.event === base && (!options.rules || r.status === 'ruleCompleted');
  const relevant = r => options.rules
    ? r.status === 'ruleTriggered' && r.event !== base && (!options.depends || options.depends === r.event)
    : r.event !== base && !(options.google && /^(gtm\.|gtag\.)/.test(r.event));
  const count = data.filter(isBase).length;
  const first = data.findIndex(isBase);
  const early = first < 0 ? [] : data.slice(0, first).filter(relevant);
  const tied = first < 0 ? [] : data.filter(r => relevant(r) && data[first].ms != null &&
    r.ms === data[first].ms && r.request !== data[first].request);
  const before = early.filter(r => !tied.includes(r));
  const failed = options.rules && data.some(r => r.event === base && r.status === 'ruleConditionFailed');
  const status = !base ? 'choose' : failed ? 'failed' : !count ? 'missing' : before.length ? 'early' :
    count > 1 ? 'multiple' : tied.length ? 'tie' : options.partial ? 'partial' :
    data.some(relevant) ? 'ordered' : 'baseOnly';
  return {stream, base, status, count, before: before.map(r=>r.event), tied: tied.map(r=>r.event),
    checked: data.filter(relevant).length, partial: !!options.partial};
}

export function pageOrder(google, adobe, sdk, opts = {}) {
  const checks = [
    checkOrder('dataLayer', google, opts.google || 'page_data_ready', {google:true,partial:opts.googlePartial}),
    checkOrder('adobeDataLayer', adobe, opts.adobe || 'page loaded', {partial:opts.adobePartial}),
    checkOrder('Web SDK', sdk, 'web.webpagedetails.pageViews', {partial:opts.sdkPartial})
  ];
  if (opts.rules) checks.push(checkOrder('Adobe Tags', opts.rules, opts.baseRule || '',
    {rules:true, depends:opts.depends, partial:opts.rulePartial}));
  return checks;
}

export function describeOrder(row, fr = false) {
  const msg = (en, french) => fr ? french : en;
  const label = row.stream + ' · ';
  const base = row.base;
  const events = row.before.slice(0,3).join(', ') + (row.before.length > 3 ? ' …' : '');
  switch(row.status) {
    case 'choose': return label + msg('Enter a base rule name to check completion.', 'Indiquez le nom de la règle de base pour vérifier son exécution.');
    case 'missing': return label + base + (row.stream === 'Adobe Tags' ? msg(' — completion not observed', ' — fin non observée') : msg(' — not observed yet', ' — pas encore observé')) + (row.checked ? ' (' + row.checked + msg(' to review)', ' à vérifier)') : '');
    case 'failed': return label + base + msg(' — condition failed', ' — condition non remplie');
    case 'early': return label + events + msg(' before ', ' avant ') + base;
    case 'multiple': return label + base + ' × ' + row.count + msg(' — check for repeat views', ' — vérifiez les vues répétées');
    case 'tie': return label + msg('Same timestamp, order uncertain', 'Même horodatage, ordre incertain');
    case 'partial': return label + msg('Partial capture, order uncertain', 'Capture partielle, ordre incertain');
    case 'baseOnly': return label + base + msg(' observed, no later events to check', ' observé, aucun autre événement à vérifier');
    default: return label + row.checked + msg(' after ', ' après ') + base;
  }
}
