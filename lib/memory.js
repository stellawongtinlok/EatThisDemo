// Shared choice memory: what earlier users picked for similar requests.
// Storage is not connected yet, so this returns no boosts and saves nothing.
// When the database is added, only this file changes.

// Returns { [restaurantId]: numberOfDistinctPeopleWhoPickedItForSimilarTags }.
async function picksForTags(/* tags */) {
  return {};
}

async function saveChoice(/* record */) {
  return { saved: false, reason: 'Storage is not connected yet.' };
}

module.exports = { picksForTags, saveChoice };
