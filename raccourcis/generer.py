"""Génère les raccourcis iOS de Bonjour Clem (fichiers .shortcut non signés).

Le code d'accès n'est jamais écrit dans le dépôt : les modèles contiennent
__CODE__, à remplacer avant de signer sur un Mac :
    sed -i '' 's/__CODE__/ton-code/' BC*.shortcut   (fichiers XML)
    shortcuts sign --mode anyone -i "BC Pas.shortcut" -o "BC Pas signé.shortcut"
"""
import plistlib, uuid, os

BASE = "https://dozmehuxxnapxjqhylex.supabase.co/functions/v1/bc?k=__CODE__"
OBJ = "￼"

def uid(): return str(uuid.uuid4()).upper()

def out(name, u): return {"OutputName": name, "OutputUUID": u, "Type": "ActionOutput"}

def url_with(prefix, attach=None):
    if attach is None:
        return {"Value": {"string": prefix, "attachmentsByRange": {}}, "WFSerializationType": "WFTextTokenString"}
    s = prefix + OBJ
    return {"Value": {"string": s, "attachmentsByRange": {"{%d, 1}" % (len(s) - 1): attach}},
            "WFSerializationType": "WFTextTokenString"}

def get(url):
    return {"WFWorkflowActionIdentifier": "is.workflow.actions.downloadurl",
            "WFWorkflowActionParameters": {"UUID": uid(), "WFURL": url, "WFHTTPMethod": "GET",
                                           "ShowHeaders": False}}

def notify(text):
    return {"WFWorkflowActionIdentifier": "is.workflow.actions.notification",
            "WFWorkflowActionParameters": {"UUID": uid(), "WFNotificationActionBody": text,
                                           "WFNotificationActionTitle": "Bonjour Clem"}}

def workflow(actions, glyph=59511, color=463140863):
    return {"WFWorkflowActions": actions, "WFWorkflowClientVersion": "2700.0.4",
            "WFWorkflowMinimumClientVersion": 900, "WFWorkflowMinimumClientVersionString": "900",
            "WFWorkflowIcon": {"WFWorkflowIconGlyphNumber": glyph, "WFWorkflowIconStartColor": color},
            "WFWorkflowImportQuestions": [], "WFWorkflowTypes": [], "WFWorkflowOutputContentItemClasses": [],
            "WFWorkflowInputContentItemClasses": ["WFStringContentItem"], "WFWorkflowHasShortcutInputVariables": False}

def pas():
    h, s = uid(), uid()
    find = {"WFWorkflowActionIdentifier": "is.workflow.actions.filter.health.quantity",
            "WFWorkflowActionParameters": {"UUID": h, "WFContentItemLimitEnabled": False,
              "WFContentItemFilter": {"Value": {"WFActionParameterFilterPrefix": 1, "WFContentPredicateBoundedDate": False,
                "WFActionParameterFilterTemplates": [
                  {"Bounded": True, "Operator": 4, "Property": "Type", "Removable": False,
                   "Values": {"Enumeration": {"Value": "Steps", "WFSerializationType": "WFStringSubstitutableState"}}},
                  {"Bounded": True, "Operator": 1002, "Property": "Start Date", "Removable": False,
                   "Values": {"Number": "7", "Unit": 16}}]},
                "WFSerializationType": "WFContentPredicateTableTemplate"}}}
    stats = {"WFWorkflowActionIdentifier": "is.workflow.actions.statistics",
             "WFWorkflowActionParameters": {"UUID": s, "WFStatisticsOperation": "Sum",
               "Input": {"Value": out("Health Samples", h), "WFSerializationType": "WFTextTokenAttachment"},
               "WFInput": {"Value": out("Health Samples", h), "WFSerializationType": "WFTextTokenAttachment"}}}
    return workflow([find, stats, get(url_with(BASE + "&pas=", out("Statistics", s)))], glyph=59772, color=4282601983)

def seance(t, label):
    return workflow([get(url_with(BASE + "&seance=" + t)), notify(label + " comptée")], glyph=59446, color=4282601983)

def ecran():
    a, e = uid(), uid()
    ask = {"WFWorkflowActionIdentifier": "is.workflow.actions.ask",
           "WFWorkflowActionParameters": {"UUID": a, "WFAskActionPrompt": "Temps d'écran aujourd'hui ? (ex. 2h05)",
                                          "WFInputType": "Text"}}
    enc = {"WFWorkflowActionIdentifier": "is.workflow.actions.urlencode",
           "WFWorkflowActionParameters": {"UUID": e, "WFEncodeMode": "Encode",
             "WFInput": url_with("", out("Provided Input", a)), "Input": url_with("", out("Provided Input", a))}}
    return workflow([ask, enc, get(url_with(BASE + "&ecran=", out("URL Encoded Text", e))), notify("Temps d'écran noté")],
                    glyph=59511, color=4282601983)

def note():
    a, e = uid(), uid()
    ask = {"WFWorkflowActionIdentifier": "is.workflow.actions.ask",
           "WFWorkflowActionParameters": {"UUID": a, "WFAskActionPrompt": "Pense-bête :", "WFInputType": "Text"}}
    enc = {"WFWorkflowActionIdentifier": "is.workflow.actions.urlencode",
           "WFWorkflowActionParameters": {"UUID": e, "WFEncodeMode": "Encode",
             "WFInput": url_with("", out("Provided Input", a)), "Input": url_with("", out("Provided Input", a))}}
    return workflow([ask, enc, get(url_with(BASE + "&note=", out("URL Encoded Text", e))), notify("Ajouté au pense-bête")],
                    glyph=59511, color=4282601983)

if __name__ == "__main__":
    d = os.path.join(os.path.dirname(os.path.abspath(__file__)), "modeles")
    os.makedirs(d, exist_ok=True)
    for name, wf in {"BC Pas": pas(), "BC Salle": seance("salle", "Séance salle"),
                     "BC Natation": seance("natation", "Séance natation"),
                     "BC Ecran": ecran(), "BC Note": note()}.items():
        with open(os.path.join(d, name + ".shortcut"), "wb") as f:
            plistlib.dump(wf, f, fmt=plistlib.FMT_XML)
    print("ok")
