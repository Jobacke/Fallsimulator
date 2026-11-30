#!/usr/bin/env python3
"""Erzeugt die Kurzbefehle „Fall des Tages“ und „Fall des Tages – Morgen“ als unsignierte .shortcut-Dateien.
Aufbau nach dem Muster von WissenRD/kurzbefehl/gen_shortcut.py.

Aufruf: python3 kurzbefehl/gen_kurzbefehle.py kurzbefehl
Danach auf dem Mac signieren: bash kurzbefehl/signieren.sh
"""
import plistlib, uuid, sys

KB_VERSION = "1.0"
APP_HEUTE = "https://simulator.vjbackhaus.de/#/heute"
NACHTDIENSTE = ["RNM", "RNH"]     # Titel der Nachtdienste im Kalender „Familie“
OBJ = "￼"


def U(): return str(uuid.uuid4()).upper()


def var(name, eigenschaft=None):
    v = {"Type": "Variable", "VariableName": name}
    if eigenschaft:
        v["Aggrandizements"] = [{"Type": "WFPropertyVariableAggrandizement", "PropertyName": eigenschaft}]
    return v


def out(uid, name): return {"Type": "ActionOutput", "OutputUUID": uid, "OutputName": name}
def att(v): return {"Value": v, "WFSerializationType": "WFTextTokenAttachment"}


def tok(*teile):
    s, ranges = "", {}
    for t in teile:
        if isinstance(t, str):
            s += t
        else:
            ranges[f"{{{len(s.encode('utf-16-le')) // 2}, 1}}"] = t
            s += OBJ
    return {"Value": {"string": s, "attachmentsByRange": ranges}, "WFSerializationType": "WFTextTokenString"}


A = []
def act(ident, **p):
    A.append({"WFWorkflowActionIdentifier": "is.workflow.actions." + ident, "WFWorkflowActionParameters": p})


def kalender_suche(uid, datumsfilter):
    """Kalenderereignisse suchen – nur Datumsfilter (Titel wird danach geprüft)."""
    act("filter.calendarevents", UUID=uid,
        WFContentItemFilter={"Value": {"WFActionParameterFilterPrefix": 1, "WFContentPredicateBoundedDate": False,
                                       "WFActionParameterFilterTemplates": [datumsfilter]},
                             "WFSerializationType": "WFContentPredicateTableTemplate"},
        WFContentItemSortProperty="Start Date", WFContentItemSortOrder="Oldest First",
        WFContentItemLimitEnabled=False)


def huelle(name, glyph, farbe):
    return {
        "WFWorkflowClientVersion": "2607.0.2",
        "WFWorkflowMinimumClientVersion": 900,
        "WFWorkflowMinimumClientVersionString": "900",
        "WFWorkflowIcon": {"WFWorkflowIconStartColor": farbe, "WFWorkflowIconGlyphNumber": glyph},
        "WFWorkflowTypes": [],
        "WFWorkflowInputContentItemClasses": ["WFStringContentItem"],
        "WFWorkflowHasOutputFallback": False,
        "WFWorkflowHasShortcutInputVariables": False,
        "WFQuickActionSurfaces": [],
        "WFWorkflowImportQuestions": [],
        "WFWorkflowActions": list(A),
    }


def fall_des_tages():
    A.clear()
    act("comment", WFCommentActionText=f"Fallsimulator – Kurzbefehl „Fall des Tages“ v{KB_VERSION}\n"
        "„Hey Siri, Fall des Tages“ öffnet den heutigen Fall auf simulator.vjbackhaus.de.")
    u = U()
    act("url", UUID=u, WFURLActionURL=APP_HEUTE)
    act("openurl", WFInput=att(out(u, "URL")))
    return huelle("Fall des Tages", 59511, 4282601983)


def morgen():
    A.clear()
    act("comment", WFCommentActionText=f"Fallsimulator – Kurzbefehl „Fall des Tages – Morgen“ v{KB_VERSION}\n"
        "Läuft jeden Morgen per Automation. Beginnt heute oder in den letzten 24 Stunden ein Nachtdienst "
        f"({' / '.join(NACHTDIENSTE)}), ist Ruhetag: keine Mitteilung. Sonst: „Fall des Tages wartet“.")

    heute, gestern = U(), U()
    kalender_suche(heute, {"Property": "Start Date", "Operator": 1002, "Removable": True, "Values": {}})
    kalender_suche(gestern, {"Property": "Start Date", "Operator": 1001, "Removable": True,
                             "Values": {"Number": 1, "Unit": 16}})

    for quelle in (heute, gestern):
        g = U()
        act("repeat.each", GroupingIdentifier=g, WFControlFlowMode=0, WFInput=att(out(quelle, "Kalenderereignisse")))
        for titel in NACHTDIENSTE:
            w = U()
            act("conditional", GroupingIdentifier=w, WFControlFlowMode=0, WFCondition=99,
                WFConditionalActionString=titel,
                WFInput={"Type": "Variable", "Variable": att(var("Repeat Item", "Title"))})
            t = U()
            act("gettext", UUID=t, WFTextActionText=tok(titel))
            act("appendvariable", WFVariableName="Ruhetag", WFInput=att(out(t, "Text")))
            act("conditional", GroupingIdentifier=w, WFControlFlowMode=2, UUID=U())
        act("repeat.each", GroupingIdentifier=g, WFControlFlowMode=2, UUID=U())

    w = U()
    act("conditional", GroupingIdentifier=w, WFControlFlowMode=0, WFCondition=101,
        WFInput={"Type": "Variable", "Variable": att(var("Ruhetag"))})
    act("notification", WFNotificationActionTitle="Fall des Tages 🚑",
        WFNotificationActionBody="Dein Fall wartet. Sag „Hey Siri, Fall des Tages“ oder öffne den Simulator.",
        WFNotificationActionSound=True)
    act("conditional", GroupingIdentifier=w, WFControlFlowMode=2, UUID=U())
    return huelle("Fall des Tages – Morgen", 59511, 463140863)


if __name__ == "__main__":
    ziel = sys.argv[1] if len(sys.argv) > 1 else "."
    for bauer, datei in [(fall_des_tages, "Fall des Tages.unsigned.shortcut"),
                         (morgen, "Fall des Tages – Morgen.unsigned.shortcut")]:
        daten = bauer()
        with open(f"{ziel}/{datei}", "wb") as f:
            plistlib.dump(daten, f, fmt=plistlib.FMT_BINARY)
        print("erstellt:", datei, len(daten["WFWorkflowActions"]), "Aktionen")
