QuantaLevels.add("gauntlet", {
  "format": "quanta-grammar/1",
  "name": "Gauntlet",
  "box": [0, 0, 32, 130],
  "play": {
    "hint": "Drains only swallow small particles: Dense passes over them. But Dense is heavy and cannot take the sharp bend after them; it swings wide, round the loop. Dense through the drains, then light again before the bend.",
    "states": ["P", "M", "D"],
    "startState": "P",
    "startMass": 22,
    "needMass": 9,
    "plan": [[1, "D"], [9, "P"]],
    "lines": [
      { "t": 0.6, "text": "Reclaim ports. They only take the small ones. Be heavy for a moment: Dense." },
      { "t": 7, "text": "And light again before the bend. Heavy things do not turn." },
      { "at": "ready", "text": "See? Nobody was reclaimed. Nobody important." }
    ],
    "checkpoint": true
  },
  "floors": [
    {
      "id": "F1",
      "plain": true,
      "walls": [
        { "id": "wall-1", "pts": [[11.15, 72.5], [11.15, 122.5]], "weight": 0.7, "side": -1, "corners": [] },
        { "id": "wall-2", "pts": [[20.15, 72.5], [20.15, 122.5]], "weight": 0.7, "side": -1, "corners": [] },
        { "id": "wall-3", "pts": [[11, 0], [11, 48]], "weight": "heavy", "side": -1, "corners": [] },
        { "id": "wall-4", "pts": [[13, 46.5], [32, 46.5]], "weight": 1.5, "side": 1, "corners": [] }
      ],
      "currents": [
        { "id": "current-1", "pts": [[16, 129.5], [16, 112.5], [16, 66.5]], "width": 8.5, "speed": 8, "round": 6 },
        { "id": "current-2", "pts": [[16, 66.5], [16, 59], [7, 52.5], [7, 21.5]], "width": 8.5, "speed": 8, "round": 5.5, "for": "light", "other": 0.4 },
        { "id": "current-3", "pts": [[16, 66.5], [16.5, 52.5], [27, 52.5], [27, 120], [16.5, 124]], "width": 8.5, "speed": 8, "round": 8.5, "for": "heavy", "other": 0.85 }
      ],
      "flows": [],
      "items": [
        { "id": "start", "type": "start", "x": 16, "y": 127 },
        { "id": "sink-1", "type": "zone", "as": "drain", "x": 15, "y": 102.5, "w": 2, "h": 2, "cap": 5 },
        { "id": "sink-2", "type": "zone", "as": "drain", "x": 15, "y": 92.5, "w": 2, "h": 2, "cap": 5 },
        { "id": "sink-3", "type": "zone", "as": "drain", "x": 15, "y": 82.5, "w": 2, "h": 2, "cap": 5 },
        { "id": "exit-1", "type": "zone", "as": "exit", "x": 0, "y": 18, "w": 11, "h": 10 }
      ]
    }
  ]
});
