import express from 'express';
import { restaurantsController } from '../controllers/restaurants.js';

export function createRestaurantsRouter(store, access) {
  const router = express.Router();
  const restaurants = restaurantsController(store, access);

  router.get('/health', restaurants.health);
  router.get('/restaurants', restaurants.listRestaurants);
  router.get('/restaurants/:id/menu', restaurants.listMenu);

  return router;
}
