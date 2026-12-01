/* Practice graphs. All data is made up for practice (no real learners, no real measurements). */
(function (root) {
  'use strict';
  var lessons = [
    {
      id: 'bus',
      title: 'A bus ride to school',
      intro: 'This graph shows how far a bus is from home during a 20-minute ride.',
      xLabel: 'Time', xName: 'Minute', xUnit: 'min', xSpoken: 'minutes',
      yLabel: 'Distance from home', yUnit: 'km', ySpoken: 'kilometres',
      points: [[0, 0], [2, 0.8], [4, 1.6], [6, 2.4], [8, 2.4], [10, 2.4], [12, 3.2], [14, 4], [16, 4.8], [18, 5.6], [20, 6.4]],
      question: 'During which minutes was the bus stopped?',
      options: ['Minute 0 to minute 4', 'Minute 6 to minute 10', 'Minute 12 to minute 16', 'The bus never stopped'],
      answer: 1,
      hint: 'When the bus is stopped, its distance from home stays the same. Listen for the same note played again, or for "No change".',
      explain: 'From minute 6 to minute 10 the distance stays at 2.4 km, so the line is flat: the bus was not moving.'
    },
    {
      id: 'bean',
      title: 'A bean plant growing',
      intro: 'A class measured a bean plant every day for 10 days.',
      xLabel: 'Day', xName: 'Day',
      yLabel: 'Height', yUnit: 'cm', ySpoken: 'centimetres',
      points: [[0, 0], [1, 0.5], [2, 1.2], [3, 2], [4, 3], [5, 5.5], [6, 7], [7, 8.2], [8, 9.1], [9, 9.6], [10, 10]],
      question: 'Between which two days did the plant grow the most?',
      options: ['Day 1 to day 2', 'Day 4 to day 5', 'Day 7 to day 8', 'Day 9 to day 10'],
      answer: 1,
      hint: 'Growing the most means the biggest step up. Listen for the biggest jump in pitch between two neighbouring notes, or compare the "Up" numbers.',
      explain: 'From day 4 to day 5 the plant went from 3 cm to 5.5 cm, up 2.5 cm. No other day adds that much, so this is the steepest part of the line.'
    },
    {
      id: 'temp',
      title: 'Temperature on a winter day',
      intro: 'A weather station recorded the temperature every 2 hours, starting at midnight.',
      xLabel: 'Time of day', xName: 'Hour', xUnit: 'h', xSpoken: 'hours',
      yLabel: 'Temperature', yUnit: '°C', ySpoken: 'degrees Celsius',
      points: [[0, -1], [2, -2], [4, -3.5], [6, -2.5], [8, 0], [10, 3], [12, 5], [14, 6], [16, 4.5], [18, 2], [20, 0.5], [22, -0.5]],
      question: 'At what hour was it coldest?',
      options: ['Hour 0 (midnight)', 'Hour 4', 'Hour 12 (noon)', 'Hour 22'],
      answer: 1,
      hint: 'The coldest moment plays the lowest note. Values below zero also play with a buzzier sound.',
      explain: 'At hour 4 the temperature is -3.5 °C, the lowest value on the graph, so it plays the lowest note.'
    },
    {
      id: 'line',
      title: 'A straight line',
      intro: 'Your maths worksheet shows a straight line on a grid.',
      xLabel: 'x', xName: 'x =',
      yLabel: 'y', yName: 'y =',
      points: [[-3, -9], [-2, -7], [-1, -5], [0, -3], [1, -1], [2, 1], [3, 3], [4, 5]],
      question: 'The line crosses the y-axis where x = 0. What is y there?',
      options: ['y = -3', 'y = 0', 'y = 1', 'y = 2'],
      answer: 0,
      hint: 'Move to the point where x = 0 (the fourth point) and listen to its value.',
      explain: 'At x = 0, y = -3, so the line crosses the y-axis at -3. Every step to the right adds 2, which is the slope.'
    },
    {
      id: 'ball',
      title: 'A ball thrown upwards',
      intro: 'A ball is thrown straight up and caught again two seconds later.',
      xLabel: 'Time', xUnit: 's', xSpoken: 'seconds',
      yLabel: 'Height', yUnit: 'm', ySpoken: 'metres',
      points: [[0, 1], [0.2, 2.8], [0.4, 4.2], [0.6, 5.2], [0.8, 5.8], [1, 6], [1.2, 5.8], [1.4, 5.2], [1.6, 4.2], [1.8, 2.8], [2, 1]],
      question: 'When is the ball at its highest point?',
      options: ['0.6 seconds', '1 second', '1.4 seconds', '2 seconds'],
      answer: 1,
      hint: 'The highest point plays the highest note. After it, the notes start to fall.',
      explain: 'At 1 second the height is 6 m. Before that the line goes up, after that it comes down, so 1 second is the top.'
    }
  ];
  if (typeof module !== 'undefined' && module.exports) module.exports = lessons;
  else root.GraphLessons = lessons;
})(this);
