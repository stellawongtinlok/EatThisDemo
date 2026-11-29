// Data source 1 of 2: a fixed sample of restaurants kept in this repository.
// The live Google source will sit beside this file and return the same shape,
// so the rest of the app does not care which one is in use.
const data = require('../../data/restaurants.json');

async function getCandidates() {
  return data.restaurants;
}

module.exports = { name: 'sample', getCandidates, note: data.note };
