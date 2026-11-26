import { timestamp } from '../credentials.js';
import { publicRestaurant } from '../rules.js';

export function restaurantsController(store, { restaurantFor }) {
  return {
    health: (req,res) => res.json({status:'ok',time:timestamp()}),
    listRestaurants: (req,res) => res.json(store.data.restaurants.map(r => publicRestaurant(store.data,r))),
    listMenu: (req,res) => {restaurantFor(req.params.id); res.json(store.data.menus[req.params.id]);},
  };
}
