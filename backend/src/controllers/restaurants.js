import { timestamp } from '../credentials.js';
import { restaurantPreview } from '../models/queries.js';

export function restaurantsController(store, { restaurantFor }) {
  return {
    health: (req, res) => res.json({ status: 'ok', time: timestamp() }),
    listRestaurants: async (req, res) => {
      const restaurants = await store.list('restaurants', {}, { order: [['id', 'ASC']] });
      res.json(await Promise.all(restaurants.map(restaurant => restaurantPreview(store, restaurant))));
    },
    listMenu: async (req, res) => {
      await restaurantFor(req.params.id);
      res.json(await store.list('menus', { restaurantId: req.params.id }, {
        attributes: { exclude: ['restaurantId'] },
      }));
    },
  };
}
