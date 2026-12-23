QuantaLevels.add("core", {
  "format": "quanta-grammar/1",
  "name": "Core",
  "box": [0, 0, 32, 145],
  "play": {
    "hint": "Touch the core: while you carry it, Ion is open, heavy and Plus at once. The drains run right into the fork: Plus is eaten, Dense is not steered. Ion is neither. Lose the core and you drop to Dense; it goes back home.",
    "states": ["P", "M", "D"],
    "startState": "P",
    "startMass": 22,
    "needMass": 16,
    "plan": [[3.5, "I"]],
    "lines": [
      { "t": 0.6, "text": "An ancilla. It lets you be two things at once: heavy, and Plus. Ion." },
      { "t": 6, "text": "You will give it back at the end, of course. Everything is given back at the end." },
      { "at": "ready", "text": "Calibration complete. The Circuit is next. The read-out is waiting for you." }
    ],
    "checkpoint": true
  },
  "floors": [
    {
      "id": "F1",
      "plain": true,
      "walls": [
        { "id": "wall-1", "pts": [[10.65, 78], [10.65, 106]], "weight": 0.7, "side": -1, "corners": [] },
        { "id": "wall-2", "pts": [[20.65, 78], [20.65, 106]], "weight": 0.7, "side": -1, "corners": [] },
        { "id": "wall-3", "pts": [[18, 53], [32, 53]], "weight": 1.5, "side": 1, "corners": [] }
      ],
      "currents": [
        { "id": "current-1", "pts": [[16, 144.5], [16, 107.5], [16, 72]], "width": 9.5, "speed": 8, "round": 7 },
        { "id": "current-2", "pts": [[16, 72], [7.5, 61.5], [7.5, 21.5]], "width": 9.5, "speed": 8, "round": 7, "for": "light", "other": 0.85 },
        { "id": "current-3", "pts": [[16, 72], [25, 61.5], [26, 135], [17, 140]], "width": 8.5, "speed": 8, "round": 7, "for": "heavy", "other": 0.85 }
      ],
      "flows": [],
      "items": [
        { "id": "start", "type": "start", "x": 16, "y": 142 },
        { "id": "core-1", "type": "core", "x": 16, "y": 122.5, "grants": "I" },
        { "id": "sink-1", "type": "zone", "as": "drain", "x": 11.6, "y": 97.5, "w": 2.5, "h": 2, "cap": 5 },
        { "id": "sink-2", "type": "zone", "as": "drain", "x": 17.9, "y": 90, "w": 2.5, "h": 2, "cap": 5 },
        { "id": "sink-3", "type": "zone", "as": "drain", "x": 11.6, "y": 82.5, "w": 2.5, "h": 2, "cap": 5 },
        { "id": "sink-4", "type": "zone", "as": "drain", "x": 17.9, "y": 75, "w": 2.5, "h": 2, "cap": 5 },
        { "id": "sink-5", "type": "zone", "as": "drain", "x": 11.6, "y": 70, "w": 2.5, "h": 2, "cap": 5 },
        { "id": "sink-6", "type": "zone", "as": "drain", "x": 10.25, "y": 65, "w": 2.5, "h": 2, "cap": 5 },
        { "id": "field-1", "type": "zone", "as": "field", "x": 7.5, "y": 66.5, "w": 16, "h": 11.5, "dir": "left", "strength": 0.6 },
        { "id": "mass-1", "type": "mass", "pts": [[15, 0], [18, 0], [18, 65], [15, 65]] },
        { "id": "exit-1", "type": "zone", "as": "exit", "x": 0, "y": 18, "w": 15, "h": 10 }
      ]
    }
  ]
});
