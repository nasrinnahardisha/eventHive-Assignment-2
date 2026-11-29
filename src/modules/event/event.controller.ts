import type { NextFunction, Request, Response } from "express";
import { AppError } from "../../types";
import sendResponse from "../../utils/sendResponse";
import { eventService } from "./event.service";

const createEvent = async (req: Request, res: Response, next: NextFunction) => {
  try {
    if (!req.user) {
      return next(new AppError(401, "Unauthorized"));
    }
    const result = await eventService.createEventIntoDB(req.user.id, req.body);
    sendResponse(res, {
      statusCode: 201,
      success: true,
      message: "Event created successfully",
      data: result,
    });
  } catch (error) {
    next(error);
  }
};

const getAllEvents = async (
  req: Request,
  res: Response,
  next: NextFunction,
) => {
  try {
    const search =
      typeof req.query.search === "string" ? req.query.search : undefined;
    const result = await eventService.getAllEventsFromDB(search);
    sendResponse(res, {
      statusCode: 200,
      success: true,
      message: "Events retrieved successfully",
      data: result,
    });
  } catch (error) {
    next(error);
  }
};

const getSingleEvent = async (
  req: Request,
  res: Response,
  next: NextFunction,
) => {
  try {
    const result = await eventService.getSingleEventFromDB(
      req.params.id as string,
    );
    sendResponse(res, {
      statusCode: 200,
      success: true,
      message: "Event retrieved successfully",
      data: result,
    });
  } catch (error) {
    next(error);
  }
};

const updateEvent = async (req: Request, res: Response, next: NextFunction) => {
  try {
    if (!req.user) {
      return next(new AppError(401, "Unauthorized"));
    }
    const result = await eventService.updateEventInDB(
      req.params.id as string,
      req.user.id,
      req.body,
    );
    sendResponse(res, {
      statusCode: 200,
      success: true,
      message: "Event updated successfully",
      data: result,
    });
  } catch (error) {
    next(error);
  }
};

const deleteEvent = async (req: Request, res: Response, next: NextFunction) => {
  try {
    if (!req.user) {
      return next(new AppError(401, "Unauthorized"));
    }
    await eventService.deleteEventFromDB(req.params.id as string, req.user.id);
    sendResponse(res, {
      statusCode: 200,
      success: true,
      message: "Event deleted successfully",
      data: null,
    });
  } catch (error) {
    next(error);
  }
};

export const eventController = {
  createEvent,
  getAllEvents,
  getSingleEvent,
  updateEvent,
  deleteEvent,
};
