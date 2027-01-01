// Loads the data and the landscape once, and puts our own research over the buildings. Everything else imports the result from here.

export const data = await (await fetch('./data.json')).json();
export const { area, sources, places, stories } = data;
