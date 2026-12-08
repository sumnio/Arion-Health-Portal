import { Router } from 'express';
import { getAddressArea, getAddressGeography } from '../services/addressGeographyService.js';

export function createAddressRouter() {
  const router = Router();
  router.get('/geography', (_request, response) => response.json(getAddressGeography()));
  router.get('/areas/:code', (request, response, next) => {
    try { return response.json(getAddressArea(request.params.code)); } catch (error) { return next(error); }
  });
  return router;
}

