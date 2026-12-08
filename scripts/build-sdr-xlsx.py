"""Builds the SDR workbooks from src/data/sdr.json (the same data the website's
Implementation pages render), one per language:
  public/downloads/markdanalytics-sdr-en.xlsx
  public/downloads/markdanalytics-sdr-fr.xlsx
Run after editing sdr.json:  python3 scripts/build-sdr-xlsx.py
Then recalculate the summary formulas (see README)."""
import json, pathlib
from openpyxl import Workbook
from openpyxl.styles import Font, PatternFill, Alignment, Border, Side
from openpyxl.utils import get_column_letter
from openpyxl.formatting.rule import CellIsRule

ROOT = pathlib.Path(__file__).resolve().parent.parent
data = json.loads((ROOT / "src/data/sdr.json").read_text())

L = {
  "en": dict(about="About", req="Requirements", sdr="SDR", dev="Developers", biz="Business users",
    title="Solution design reference: markdanalytics.ca demo store and news site",
    intro="Illustrative SDR for fictional demo sites (Taiga Supply Co., Balsam Daily). Every value sent to analytics is English, whatever the page language. These are demo sites sharing one domain. In production each would be on its own domain with its own report suite, so credit crossing sites (a news story credited with a store order) and a shared ECID would not happen without cross-domain identity. This SDR is the shared standard all three sites follow: the wiki, the store and the news site.",
    version="Version", updated="Updated", owner="Owner", source="Source",
    source_v="src/data/sdr.json in the site's repository; the website renders the same data.",
    legend="How to use this workbook",
    legend_rows=[("Requirements", "Business questions, the decision each informs, and the variables that answer it."),
                 ("SDR", "Every variable: Adobe slot, data layer source, expiry and allocation, GA4 equivalent, status."),
                 ("Developers", "What the page must expose, with a one-line reason."),
                 ("Business users", "What each variable means, what to pair it with, and why it's an eVar or a prop."),
                 ("Link names", "For developers: the attributes that name links automatically, and the script that reads them."),
                 ("Status", "Live = collected and checked in the browser; Proposed = designed, not built.")],
    summary="Summary", live="Live", proposed="Proposed", total="Variables",
    h_req=["ID","Question","Decision it informs","KPIs","Site","Priority","Owner","Answered by"],
    h_sdr=["Variable","Name","Requirements","Data layer source","Example","Expiry","Allocation","Set on","GA4","GA4 scope","Status","Check rule","Platform scope","Mobile app source","Mobile app call","Mobile notes","Mobile status"],
    mobile="Mobile", h_mobile=["Topic","Web (today)","Mobile app (proposed)","To confirm"],
    scope={"both":"Web + app","web":"Web only","app":"App only"}, mstatus={"proposed":"Proposed","na":"Not applicable"},
    mobile_note="Columns M to Q on the SDR sheet say which rows would also apply to an iOS and Android app, and how. Rows eVar15 to eVar18, event19 and event20 are new; all but eVar15 (platform, which would send web, ios or android; the website does not send it yet) are app-only. The Mobile sheet compares web and app. Notes on a mobile implementation are planned, not started: nothing here is built, and every mobile row is Proposed or Not applicable.",
    mobile_counts=("Mobile (draft)", "Web + app rows", "Web only rows", "App only rows"),
    h_dev=["Expose in the data layer","Why (brief)","Example","Send on","Status"],
    h_biz=["Name","What it means","Pair it with","Don’t pair it with","Why this kind of variable","Adobe","Example","GA4","Status"],
    site={"all":"All","store-media":"Store & Media","store":"Store","media":"Media"}, prio={"High":"High","Medium":"Medium"}, all="All variables",
    links="Link names", h_links=["Attribute","Put it on","Value","Example"],
    links_intro="Links are named region:element:detail by src/scripts/link-names.ts. Templates mark containers; every link inside inherits the context. Format rules: product page specification, section 4.",
    links_rows=[
      ("data-region", "The page area", "header, pdp, footer or search", '<header data-region="header">'),
      ("data-module", "A component in the area; on the link itself for a single-purpose link (its text is left out)", "Lowercase component name", '<ul data-module="nav">'),
      ("data-position", "Each item in a repeating list", "Position, counting from 1", '<article data-position="2">'),
      ("data-item-id + data-item-name", "The container of what the link acts on", "SKU and English product name", '<form data-item-id="TG-PK-101" data-item-name="Tidepool daypack">'),
      ("data-link-name", "A link whose visible text is translated or changes", "English text", '<a data-link-name="Packs & bags">Sacs</a>'),
      ("data-link-event", "An element that already sends its own event", "No value", "<button data-link-event> on add to cart"),
    ],
    script_head="Script source: src/scripts/link-names.ts (as built into the site)"),
  "fr": dict(about="À propos", req="Besoins", sdr="SDR", dev="Développeurs", biz="Utilisateurs d’affaires",
    title="Référence de conception de la solution : boutique et site de nouvelles démo de markdanalytics.ca",
    intro="SDR illustrative pour des sites démo fictifs (Taiga Supply Co., Balsam Daily). Chaque valeur envoyée à l’analytique est en anglais, quelle que soit la langue de la page. Ces sites de démonstration partagent un seul domaine. En production, chacun aurait son propre domaine et sa propre suite de rapports : le crédit ne passerait donc pas d’un site à l’autre (un article de nouvelles crédité d’une commande de la boutique) et l’ECID ne serait pas partagé sans identité interdomaine. Cette SDR est la norme commune que suivent les trois sites : le wiki, la boutique et le site de nouvelles.",
    version="Version", updated="Mise à jour", owner="Responsable", source="Source",
    source_v="src/data/sdr.json dans le dépôt du site; le site web affiche les mêmes données.",
    legend="Comment utiliser ce classeur",
    legend_rows=[("Besoins", "Questions d’affaires, décision éclairée et variables qui y répondent."),
                 ("SDR", "Chaque variable : emplacement Adobe, source dans la couche de données, expiration et attribution, équivalent GA4, statut."),
                 ("Développeurs", "Ce que la page doit exposer, avec une raison en une ligne."),
                 ("Utilisateurs d’affaires", "Ce que signifie chaque variable, à quoi l’associer, et pourquoi c’est une eVar ou une prop."),
                 ("Noms de liens", "Pour les développeurs : les attributs qui nomment les liens automatiquement, et le script qui les lit."),
                 ("Statut", "En production = recueillie et vérifiée dans le navigateur; Proposé = conçue, pas construite.")],
    summary="Résumé", live="En production", proposed="Proposé", total="Variables",
    h_req=["ID","Question","Décision éclairée","Indicateurs","Site","Priorité","Responsable","Variables"],
    h_sdr=["Variable","Nom","Besoins","Source (couche de données)","Exemple","Expiration","Attribution","Fixée sur","GA4","Portée GA4","Statut","Règle de vérification","Portée par plateforme","Source dans l’application","Appel dans l’application","Notes sur l’application","Statut mobile"],
    mobile="Mobile", h_mobile=["Sujet","Web (aujourd’hui)","Application mobile (proposée)","À confirmer"],
    scope={"both":"Web et application","web":"Web seulement","app":"Application seulement"}, mstatus={"proposed":"Proposé","na":"Sans objet"},
    mobile_note="Les colonnes M à Q de la feuille SDR indiquent quelles lignes s’appliqueraient aussi à une application iOS et Android, et comment. Les lignes eVar15 à eVar18, event19 et event20 sont nouvelles; toutes sauf eVar15 (la plateforme, que le Web envoie aussi) sont propres à l’application. La feuille Mobile compare le Web et l’application. Des notes sur une mise en œuvre pour application mobile sont prévues, mais pas commencées : rien ici n’est construit, et chaque ligne mobile est Proposée ou Sans objet.",
    mobile_counts=("Mobile (ébauche)", "Lignes Web et application", "Lignes Web seulement", "Lignes application seulement"),
    h_dev=["À exposer dans la couche de données","Pourquoi (en bref)","Exemple","Envoyer sur","Statut"],
    h_biz=["Nom","Ce que ça signifie","À associer à","À ne pas associer à","Pourquoi ce type de variable","Adobe","Exemple","GA4","Statut"],
    site={"all":"Tous","store-media":"Boutique et médias","store":"Boutique","media":"Médias"}, prio={"High":"Haute","Medium":"Moyenne"}, all="Toutes les variables",
    links="Noms de liens", h_links=["Attribut","Où le mettre","Valeur","Exemple"],
    links_intro="Les liens sont nommés région:élément:détail par src/scripts/link-names.ts. Les gabarits balisent les conteneurs; chaque lien à l’intérieur hérite du contexte. Règles de format : spécification de la fiche produit, section 4.",
    links_rows=[
      ("data-region", "La zone de la page", "header, pdp, footer ou search", '<header data-region="header">'),
      ("data-module", "Un composant dans la zone; sur le lien lui-même pour un lien à usage unique (son texte est omis)", "Nom du composant, en minuscules", '<ul data-module="nav">'),
      ("data-position", "Chaque élément d’une liste répétée", "Position, en comptant à partir de 1", '<article data-position="2">'),
      ("data-item-id + data-item-name", "Le conteneur de ce sur quoi le lien agit", "SKU et nom anglais du produit", '<form data-item-id="TG-PK-101" data-item-name="Tidepool daypack">'),
      ("data-link-name", "Un lien dont le texte affiché est traduit ou change", "Texte anglais", '<a data-link-name="Packs & bags">Sacs</a>'),
      ("data-link-event", "Un élément qui envoie déjà son propre événement", "Aucune valeur", "<button data-link-event> sur l’ajout au panier"),
    ],
    script_head="Code source : src/scripts/link-names.ts (tel qu’intégré au site; commentaires en anglais)"),
}

FONT = "Arial"
NAVY = "14213D"
head_font = Font(name=FONT, bold=True, color="FFFFFF", size=10)
head_fill = PatternFill("solid", start_color=NAVY)
body_font = Font(name=FONT, size=10)
thin = Side(style="thin", color="D5DAE1")
border = Border(left=thin, right=thin, top=thin, bottom=thin)
wrap = Alignment(wrap_text=True, vertical="top")

def check_text(v):
    """Compact text form of a row's optional check rule (read by tools/sdr-check; syntax in its README)."""
    c = v.get("check")
    if not c:
        return None
    parts = [f"{k}={c[k]}" for k in ("when", "source", "pattern", "absentOn") if c.get(k)]
    if c.get("events"):
        parts.append("events=" + "|".join(f"{k}:{x}" for k, x in c["events"].items()))
    if c.get("optional"):
        parts.append("optional=true")
    return "; ".join(parts)

def table(ws, headers, rows, widths, status_col=None, lang="en"):
    ws.append(headers)
    for c in ws[1]:
        c.font, c.fill, c.alignment, c.border = head_font, head_fill, Alignment(wrap_text=True, vertical="center"), border
    for r in rows:
        ws.append(r)
    for row in ws.iter_rows(min_row=2):
        for c in row:
            c.font, c.alignment, c.border = body_font, wrap, border
    for i, w in enumerate(widths, 1):
        ws.column_dimensions[get_column_letter(i)].width = w
    ws.freeze_panes = "B2"
    ws.auto_filter.ref = f"A1:{get_column_letter(len(headers))}{len(rows)+1}"
    if status_col:
        col = get_column_letter(status_col)
        rng = f"{col}2:{col}{len(rows)+1}"
        live, prop = L[lang]["live"], L[lang]["proposed"]
        ws.conditional_formatting.add(rng, CellIsRule(operator="equal", formula=[f'"{live}"'], fill=PatternFill("solid", start_color="DDEFE3")))
        ws.conditional_formatting.add(rng, CellIsRule(operator="equal", formula=[f'"{prop}"'], fill=PatternFill("solid", start_color="FBEBC8")))

def build(lang):
    t = L[lang]
    tx = lambda o: o[lang]
    st = lambda s: t["live"] if s == "live" else t["proposed"]
    req = {r["id"]: r for r in data["requirements"]}
    wb = Workbook()

    # About sheet
    ws = wb.active
    ws.title = t["about"]
    ws["A1"] = t["title"]; ws["A1"].font = Font(name=FONT, bold=True, size=14, color=NAVY)
    ws["A2"] = t["intro"]; ws["A2"].font = body_font; ws["A2"].alignment = wrap
    ws.merge_cells("A2:D2"); ws.row_dimensions[2].height = 90
    for i, (k, v) in enumerate([(t["version"], data["version"]), (t["updated"], data["updated"]),
                                (t["owner"], "Mark Dykeman"), (t["source"], t["source_v"])], start=4):
        ws.cell(i, 1, k).font = Font(name=FONT, bold=True, size=10)
        ws.cell(i, 2, v).font = body_font
    ws["A9"] = t["legend"]; ws["A9"].font = Font(name=FONT, bold=True, size=12, color=NAVY)
    for i, (k, v) in enumerate(t["legend_rows"], start=10):
        ws.cell(i, 1, k).font = Font(name=FONT, bold=True, size=10)
        c = ws.cell(i, 2, v); c.font = body_font; c.alignment = wrap
        ws.merge_cells(start_row=i, start_column=2, end_row=i, end_column=4)
    ws["A16"] = t["summary"]; ws["A16"].font = Font(name=FONT, bold=True, size=12, color=NAVY)
    n = len(data["variables"]) + 1
    sdr_sheet = f"'{t['sdr']}'"
    for i, (label, formula) in enumerate([
        (t["total"], f"=COUNTA({sdr_sheet}!A2:A{n})"),
        (t["live"], f'=COUNTIF({sdr_sheet}!K2:K{n},"{t["live"]}")'),
        (t["proposed"], f'=COUNTIF({sdr_sheet}!K2:K{n},"{t["proposed"]}")'),
    ], start=17):
        ws.cell(i, 1, label).font = Font(name=FONT, bold=True, size=10)
        ws.cell(i, 2, formula).font = body_font
    mlabel, c_both, c_web, c_app = t["mobile_counts"]
    ws.cell(20, 1, mlabel).font = Font(name=FONT, bold=True, size=10)
    c = ws.cell(20, 2, t["mobile_note"]); c.font = body_font; c.alignment = wrap
    ws.merge_cells("B20:D20"); ws.row_dimensions[20].height = 78
    for i, (label, key) in enumerate([(c_both, "both"), (c_web, "web"), (c_app, "app")], start=21):
        ws.cell(i, 1, label).font = Font(name=FONT, bold=True, size=10)
        ws.cell(i, 2, f'=COUNTIF({sdr_sheet}!M2:M{n},"{t["scope"][key]}")').font = body_font
    ws.column_dimensions["A"].width = 24
    for col in "BCD":
        ws.column_dimensions[col].width = 40

    # Requirements
    ws = wb.create_sheet(t["req"])
    rows = []
    for r in data["requirements"]:
        vars_ = ", ".join(v["adobe"] for v in data["variables"] if r["id"] in v["reqs"]) or t["all"]
        rows.append([r["id"], tx(r["question"]), tx(r["decision"]), tx(r["kpis"]), t["site"][r["site"]], t["prio"][r["priority"]], tx(r["owner"]), vars_])
    table(ws, t["h_req"], rows, [9, 48, 34, 40, 11, 10, 22, 30])

    # SDR
    ws = wb.create_sheet(t["sdr"])
    rows = [[v["adobe"], tx(v["name"]), ", ".join(v["reqs"]), v["dl"], v["example"], v["expiry"], v["allocation"],
             tx(v["setOn"]), v["ga4"]["name"], v["ga4"]["scope"], st(v["status"]), check_text(v),
             t["scope"][v["mobile"]["scope"]], tx(v["mobile"]["source"]), tx(v["mobile"]["call"]),
             tx(v["mobile"]["notes"]) if "notes" in v["mobile"] else None, t["mstatus"][v["mobile"]["status"]]] for v in data["variables"]]
    # Column K stays Status and M stays Platform scope (the About sheet's summary formulas read them);
    # Check rule is L, then the five mobile columns M to Q
    table(ws, t["h_sdr"], rows, [22, 26, 13, 34, 28, 11, 13, 26, 30, 10, 14, 60, 16, 36, 36, 52, 14], status_col=11, lang=lang)

    # Developers
    ws = wb.create_sheet(t["dev"])
    rows = [[v["dl"], tx(req[v["reqs"][0]]["question"]), v["example"], tx(v["setOn"]), st(v["status"])]
            for v in data["variables"] if v["type"] != "prop"]
    table(ws, t["h_dev"], rows, [36, 52, 30, 30, 14], status_col=5, lang=lang)

    # Business users
    ws = wb.create_sheet(t["biz"])
    rows = [[tx(v["name"]), tx(v["meaning"]), tx(v["metrics"]), tx(v["avoid"]) if "avoid" in v else None, tx(v["why"]),
             v["adobe"], v["example"], v["ga4"]["name"], st(v["status"])]
            for v in data["variables"]]
    table(ws, t["h_biz"], rows, [26, 44, 34, 30, 44, 22, 30, 30, 14], status_col=9, lang=lang)

    # Mobile: web and app side by side, topic by topic
    ws = wb.create_sheet(t["mobile"])
    rows = [[tx(m["topic"]), tx(m["web"]), tx(m["app"]), tx(m["confirm"])] for m in data["mobileComparison"]]
    table(ws, t["h_mobile"], rows, [22, 44, 60, 44])

    # Link names (developers): attribute rules, then the script itself, one line per row
    ws = wb.create_sheet(t["links"])
    table(ws, t["h_links"], [list(r) for r in t["links_rows"]], [28, 50, 30, 56])
    ws.freeze_panes = None
    row = len(t["links_rows"]) + 3
    ws.cell(row, 1, t["links_intro"]).font = body_font
    ws.cell(row, 1).alignment = wrap
    ws.merge_cells(start_row=row, start_column=1, end_row=row, end_column=4); ws.row_dimensions[row].height = 30
    row += 2
    ws.cell(row, 1, t["script_head"]).font = Font(name=FONT, bold=True, size=12, color=NAVY)
    code_font = Font(name="Courier New", size=9)
    for line in (ROOT / "src/scripts/link-names.ts").read_text().splitlines():
        row += 1
        c = ws.cell(row, 1, line if line.strip() else None)
        c.font = code_font
        if line.startswith("="): c.data_type = "s"

    out = ROOT / f"public/downloads/markdanalytics-sdr-{lang}.xlsx"
    wb.save(out)
    print("wrote", out.relative_to(ROOT))

for lang in ("en", "fr"):
    build(lang)
