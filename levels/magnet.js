QuantaLevels.add("magnet", {
  "format": "quanta-grammar/1",
  "name": "Magnet",
  "box": [0, 0, 32, 130],
  "play": {
    "hint": "In a magnetic field a moving charge curves: Plus turns clockwise, Minus anticlockwise, Dense goes straight on. In the first basin you rise, and Plus turns right, out. The second you fall into: which way out is it now?",
    "states": ["P", "M", "D"],
    "startState": "M",
    "startMass": 22,
    "needMass": 10,
    "plan": [[0.5, "P"], [14, "M"]],
    "lines": [
      { "t": 0.6, "text": "Coils bend whatever moves and carries charge. Plus turns clockwise, Minus the other way." },
      { "t": 10, "text": "Falling is not rising. Think about which way is out." },
      { "at": "ready", "text": "You found the way out. Remember that you did that." }
    ],
    "checkpoint": true
  },
  "floors": [
    {
      "id": "F1",
      "plain": true,
      "walls": [
        { "id": "wall-1", "pts": [[10.65, 100.5], [10.65, 122.5]], "weight": 0.7, "side": -1, "corners": [] },
        { "id": "wall-2", "pts": [[20.65, 100.5], [20.65, 122.5]], "weight": 0.7, "side": -1, "corners": [] },
        { "id": "wall-3", "pts": [[6.5, 77], [26, 77]], "weight": 1.5, "side": 1, "corners": [] },
        { "id": "wall-4", "pts": [[26, 32.5], [26, 90]], "weight": "std", "side": -1, "corners": [] },
        { "id": "wall-5", "pts": [[11.15, 21.5], [11.15, 39]], "weight": 0.7, "side": -1, "corners": [] },
        { "id": "wall-6", "pts": [[20.15, 30], [20.15, 39]], "weight": 0.7, "side": -1, "corners": [] },
        { "id": "wall-7", "pts": [[11, 20], [32, 20]], "weight": 1.5, "side": 1, "corners": [] }
      ],
      "currents": [
        { "id": "current-1", "pts": [[16, 129.5], [16, 100.5]], "width": 9, "speed": 8.5 },
        { "id": "current-2", "pts": [[22, 94.5], [30, 94.5], [30, 26], [16, 26], [16, 41]], "width": 5.5, "speed": 8.5, "round": 5.5 },
        { "id": "current-3", "pts": [[10, 94.5], [3, 94.5], [3, 124], [15, 128]], "width": 6, "speed": 8, "round": 4.5 },
        { "id": "current-4", "pts": [[16, 89], [16, 82], [3, 82], [3, 91]], "width": 7, "speed": 8, "round": 4.5 },
        { "id": "current-5", "pts": [[21, 42.5], [24, 42.5], [24, 53]], "width": 6, "speed": 7, "round": 2.5 },
        { "id": "current-6", "pts": [[11, 42.5], [3.5, 42.5], [3, 85]], "width": 6, "speed": 8, "round": 4.5 },
        { "id": "current-7", "pts": [[16, 54], [16, 71.5], [3.5, 71.5]], "width": 6.5, "speed": 8, "round": 4.5 }
      ],
      "flows": [],
      "items": [
        { "id": "start", "type": "start", "x": 16, "y": 127 },
        { "id": "magnet-1", "type": "zone", "as": "magnet", "x": 5, "y": 88, "w": 20, "h": 12.5 },
        { "id": "magnet-2", "type": "zone", "as": "magnet", "x": 5, "y": 39, "w": 20.5, "h": 15 },
        { "id": "sink-1", "type": "zone", "as": "drain", "x": 2, "y": 107.5, "w": 2, "h": 2, "cap": 3 },
        { "id": "exit-1", "type": "zone", "as": "exit", "x": 22, "y": 48, "w": 4, "h": 8 }
      ]
    }
  ]
});
