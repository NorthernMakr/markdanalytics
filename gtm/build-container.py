"""Builds gtm/markdanalytics-ga4-container.json, a GTM container import file.

Import it in GTM: Admin > Import Container > choose this file >
workspace "Existing" (Default Workspace) > option "Merge" + "Rename conflicting".

Run: python3 gtm/build-container.py
"""
import json, datetime, pathlib

MEASUREMENT_ID = "G-5D6JRL0L61"
GTM_PUBLIC_ID = "GTM-NM7SRRNT"
ALL_PAGES = "2147479553"       # built-in "All Pages" trigger
INITIALIZATION = "2147479573"  # built-in "Initialization - All Pages" trigger

ids = iter(range(1, 1000))
variables, triggers, tags = [], [], []


def tmpl(key, value): return {"type": "TEMPLATE", "key": key, "value": value}


def params_table(key, pairs):
    return {"type": "LIST", "key": key, "list": [
        {"type": "MAP", "map": [tmpl("parameter", k), tmpl("parameterValue", v)]} for k, v in pairs
    ]}


def dlv(path, name=None):
    name = name or f"DLV - {path}"
    if any(v["name"] == name for v in variables):  # reuse: GTM rejects duplicate names
        return "{{" + name + "}}"
    variables.append({
        "accountId": "0", "containerId": "0", "variableId": str(next(ids)),
        "name": name, "type": "v",
        "parameter": [
            {"type": "INTEGER", "key": "dataLayerVersion", "value": "2"},
            {"type": "BOOLEAN", "key": "setDefaultValue", "value": "false"},
            tmpl("name", path),
        ],
    })
    return "{{" + name + "}}"


def const(name, value):
    variables.append({
        "accountId": "0", "containerId": "0", "variableId": str(next(ids)),
        "name": name, "type": "c", "parameter": [tmpl("value", value)],
    })
    return "{{" + name + "}}"


def lookup(name, input_var, rows, default=None):
    """Lookup table variable: turns raw values into labels analysts can read."""
    params = [
        tmpl("input", input_var),
        {"type": "LIST", "key": "map", "list": [
            {"type": "MAP", "map": [tmpl("key", k), tmpl("value", v)]} for k, v in rows
        ]},
    ]
    if default is not None:
        params += [{"type": "BOOLEAN", "key": "setDefaultValue", "value": "true"}, tmpl("defaultValue", default)]
    variables.append({
        "accountId": "0", "containerId": "0", "variableId": str(next(ids)),
        "name": name, "type": "smm", "parameter": params,
    })
    return "{{" + name + "}}"


def custom_js(name, code):
    variables.append({
        "accountId": "0", "containerId": "0", "variableId": str(next(ids)),
        "name": name, "type": "jsm", "parameter": [tmpl("javascript", code)],
    })
    return "{{" + name + "}}"


def event_trigger(name, regex):
    tid = str(next(ids))
    triggers.append({
        "accountId": "0", "containerId": "0", "triggerId": tid,
        "name": name, "type": "CUSTOM_EVENT",
        "customEventFilter": [{
            "type": "MATCH_REGEX",
            "parameter": [tmpl("arg0", "{{_event}}"), tmpl("arg1", regex)],
        }],
    })
    return tid


def ga4_event(name, trigger_id, params=(), ecommerce=False):
    p = [
        tmpl("eventName", "{{Event}}"),
        tmpl("measurementIdOverride", MID),
        {"type": "BOOLEAN", "key": "sendEcommerceData", "value": "true" if ecommerce else "false"},
    ]
    if ecommerce:
        p.append(tmpl("getEcommerceDataFrom", "dataLayer"))
    if params:
        p.append(params_table("eventSettingsTable", params))
    tags.append({
        "accountId": "0", "containerId": "0", "tagId": str(next(ids)),
        "name": name, "type": "gaawe", "parameter": p,
        "firingTriggerId": [trigger_id], "tagFiringOption": "ONCE_PER_EVENT",
        "monitoringMetadata": {"type": "MAP"}, "consentSettings": {"consentStatus": "NOT_SET"},
    })


# --- Variables -----------------------------------------------------------
MID = const("GA4 - Measurement ID", MEASUREMENT_ID)
page_name = dlv("page.name")
page_type = dlv("page.type")
# page.section says which SITE (wiki, shop, media); page.subsection is the level below it
page_section = dlv("page.section")
page_subsection = dlv("page.subsection")
# Page address without query string or #anchor, built in the browser (page.urlClean); the full address is GA4's page_location
page_url_clean = dlv("page.urlClean")
site_name = dlv("page.siteName")
environment = dlv("page.environment")
login = dlv("user.loginStatus")
# Language: the page's language (built into the page) and the visitor's browser
# language (read as the page loads). (user.languageMatch stays in the data layer only: a segment on the two finds matches.) Every other value is English in both
# languages, so analysts segment on these rather than seeing pages split in two.
page_language = dlv("page.language")
browser_language = dlv("user.browserLanguage")
# GA4 has no pageName. Its Pages and screens report groups by page title, which
# GA4 reads from the browser tab (French on French pages). Sending the English
# page name as page_title makes that report work like Adobe's Pages report:
# one row per page, whatever the language. page_location stays the real URL
# (French addresses on French pages), like Adobe's Page URL.
content_category = dlv("content.category")
content_section = dlv("content.section")
content_author = dlv("content.author")
content_publish = dlv("content.publishDate")
# News story context (SDR 1.7, eVar31-38): the English title, a short internal name, the slug, and two numbers.
# Title length is counted here, in tag management; character count of the body is computed when the page is built.
content_title = dlv("content.title")
content_name = dlv("content.name")
content_id = dlv("content.id")
content_character_count = dlv("content.characterCount")
content_title_length = custom_js(
    "JS - content.title length",
    "function () { var t = {{DLV - content.title}}; return typeof t === 'string' && t ? String(t.length) : undefined; }")
# Previous page and how much of it was viewed (src/scripts/scroll.ts; empty on the first page of a visit)
previous_page = dlv("previousPage.name")
previous_ppv = dlv("previousPage.percentViewed")

# --- Google tag (GA4), fires first on every page ------------------------------
PAGE_DATA_READY = event_trigger("CE - page_data_ready", "^page_data_ready$")
tags.append({
    "accountId": "0", "containerId": "0", "tagId": str(next(ids)),
    "name": "GA4 - Google tag", "type": "googtag",
    "parameter": [
        tmpl("tagId", MID),
        # Shared parameters: sent with every GA4 event from this container
        params_table("configSettingsTable", [
            ("page_title", page_name),
            ("page_name", page_name),
            ("page_type", page_type),
            ("site_section", page_section),
            ("site_subsection", page_subsection),
            ("page_url_clean", page_url_clean),
            ("site_name", site_name),
            ("site_environment", environment),
            ("login_status", login),
            ("page_language", page_language),
            ("browser_language", browser_language),
            ("content_category", content_category),
            ("content_section", content_section),
            ("content_author", content_author),
            ("content_publish_date", content_publish),
            ("content_title", content_title),
            ("content_name", content_name),
            ("content_id", content_id),
            ("content_title_length", content_title_length),
            ("content_character_count", content_character_count),
            ("previous_page_name", previous_page),
            ("previous_page_percent_viewed", previous_ppv),
        ]),
    ],
    # Fires on the site's own page_data_ready push, NOT on the built-in Initialization trigger.
    # Initialization runs before Tag Manager has read anything already in the data layer, so every
    # {{DLV - page.*}} variable was still empty and the page view went out with no page details and the
    # browser tab title (found on the live site Nov 29; proven by serving the container both ways).
    # page_data_ready is the first thing the page pushes, so this tag still fires before any event tag.
    "firingTriggerId": [PAGE_DATA_READY], "tagFiringOption": "ONCE_PER_EVENT",
    "monitoringMetadata": {"type": "MAP"}, "consentSettings": {"consentStatus": "NOT_SET"},
})

# --- Ecommerce: one tag, event name passed through ------------------------------
ecom_events = [
    "view_item_list", "select_item", "view_item", "add_to_cart", "remove_from_cart",
    "add_to_wishlist", "view_cart", "begin_checkout", "add_shipping_info",
    "add_payment_info", "purchase", "view_promotion", "select_promotion",
]
ecom_trigger = event_trigger("CE - GA4 ecommerce events", "^(" + "|".join(ecom_events) + ")$")
ga4_event("GA4 - Event - Ecommerce", ecom_trigger,
          params=[("cart_source", dlv("cart_source")),
                  ("link_name", dlv("link_name")), ("link_region", dlv("link_region"))], ecommerce=True)

# --- Video (same names GA4 uses for YouTube) ----------------------------------------
video_trigger = event_trigger("CE - Video events", "^video_(start|progress|complete|pause|seek)$")
ga4_event("GA4 - Event - Video", video_trigger, params=[
    ("video_title", dlv("video_title")),
    ("video_url", dlv("video_url")),
    ("video_provider", dlv("video_provider")),
    ("video_percent", dlv("video_percent")),
    ("video_current_time", dlv("video_current_time")),
    ("video_duration", dlv("video_duration")),
    # Descriptive fields (SDR 1.7, eVar42-49): all English
    ("video_name", dlv("video_name")),
    ("video_id", dlv("video_id")),
    ("video_author", dlv("video_author")),
    ("video_subject", dlv("video_subject")),
    ("video_publish_date", dlv("video_publish_date")),
    ("video_title_length", custom_js(
        "JS - video_title length",
        "function () { var t = {{DLV - video_title}}; return typeof t === 'string' && t ? String(t.length) : undefined; }")),
    # "short" under 360 seconds (6 minutes), otherwise "long"
    ("video_length_type", custom_js(
        "JS - video length type",
        "function () { var d = Number({{DLV - video_duration}}); return d > 0 ? (d < 360 ? 'short' : 'long') : undefined; }")),
])

# --- Scroll depth on article bodies ---------------------------------------------------
scroll_trigger = event_trigger("CE - scroll_depth", "^scroll_depth$")
ga4_event("GA4 - Event - Scroll depth", scroll_trigger, params=[
    ("percent_scrolled", dlv("percent_scrolled")),
])

# --- Page scroll reach, every page: 25/50/75/100% of the whole page --------------------
page_scroll_trigger = event_trigger("CE - page_scroll", "^page_scroll$")
ga4_event("GA4 - Event - Page scroll", page_scroll_trigger, params=[
    ("percent_scrolled", dlv("percent_scrolled")),
])

# --- Teaser / internal link clicks on the media site ---------------------------------------
click_trigger = event_trigger("CE - content_click", "^content_click$")
ga4_event("GA4 - Event - Content click", click_trigger, params=[
    ("link_module", dlv("link_module")),
    ("link_position", dlv("link_position")),
    ("link_text", dlv("link_text")),
    ("link_url", dlv("link_url")),
])

# --- Named links and buttons (src/scripts/link-names.ts: region:element:detail) ---------
link_trigger = event_trigger("CE - link_click", "^link_click$")
ga4_event("GA4 - Event - Link click", link_trigger, params=[
    ("link_name", dlv("link_name")),
    ("link_region", dlv("link_region")),
    ("link_url", dlv("link_url")),
])

# Links to a file and to another site (same names and regions; the link click is not sent for them)
download_trigger = event_trigger("CE - file_download", "^file_download$")
ga4_event("GA4 - Event - File download", download_trigger, params=[
    ("file_name", dlv("file_name")),
    ("file_extension", dlv("file_extension")),
    ("link_url", dlv("link_url")),
    ("link_name", dlv("link_name")),
    ("link_region", dlv("link_region")),
])
outbound_trigger = event_trigger("CE - outbound_click", "^outbound_click$")
ga4_event("GA4 - Event - Outbound click", outbound_trigger, params=[
    ("link_domain", dlv("link_domain")),
    ("link_url", dlv("link_url")),
    ("link_name", dlv("link_name")),
    ("link_region", dlv("link_region")),
])

# --- Site search (wiki, store, news): Google's recommended search event ------------------
search_trigger = event_trigger("CE - search", "^search$")
ga4_event("GA4 - Event - Search", search_trigger, params=[
    ("search_term", dlv("search_term")),
    ("search_results", dlv("search_results")),
    ("search_site", dlv("search_site")),
])

# --- Catalog filter -------------------------------------------------------------------
filter_trigger = event_trigger("CE - filter_applied", "^filter_applied$")
ga4_event("GA4 - Event - Filter applied", filter_trigger, params=[
    ("filter_type", dlv("filter_type")),
    ("filter_value", dlv("filter_value")),
])

# --- Forms (contact page). Never carries what the visitor typed. --------------------------
form_trigger = event_trigger("CE - Form events", "^(form_start|generate_lead|form_error)$")
ga4_event("GA4 - Event - Forms", form_trigger, params=[
    ("form_name", dlv("form_name")),
    ("form_topic", dlv("form_topic")),
    ("error_field", dlv("error_field")),
])

# --- Language switch (EN | FR link at the top of every page) -----------------------------
lang_trigger = event_trigger("CE - language_switch", "^language_switch$")
ga4_event("GA4 - Event - Language switch", lang_trigger, params=[
    ("language_from", dlv("language_from")),
    ("language_to", dlv("language_to")),
    ("link_name", dlv("link_name")),
    ("link_region", dlv("link_region")),
])

container = {
    "exportFormatVersion": 2,
    "exportTime": datetime.datetime.now().strftime("%Y-%m-%d %H:%M:%S"),
    "containerVersion": {
        "path": "accounts/0/containers/0/versions/0",
        "accountId": "0", "containerId": "0", "containerVersionId": "0",
        "container": {
            "path": "accounts/0/containers/0", "accountId": "0", "containerId": "0",
            "name": "markdanalytics.ca", "publicId": GTM_PUBLIC_ID, "usageContext": ["WEB"],
        },
        "tag": tags,
        "trigger": triggers,
        "variable": variables,
        "builtInVariable": [
            {"accountId": "0", "containerId": "0", "type": "PAGE_URL", "name": "Page URL"},
            {"accountId": "0", "containerId": "0", "type": "PAGE_PATH", "name": "Page Path"},
            {"accountId": "0", "containerId": "0", "type": "EVENT", "name": "Event"},
        ],
    },
}

out = pathlib.Path(__file__).with_name("markdanalytics-ga4-container.json")
out.write_text(json.dumps(container, indent=2))
print(f"wrote {out}: {len(tags)} tags, {len(triggers)} triggers, {len(variables)} variables")
