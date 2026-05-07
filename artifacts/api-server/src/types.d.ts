import "express-serve-static-core";
import type { User, Admin } from "@workspace/db";

declare module "express-serve-static-core" {
  interface Request {
    user?: User;
    admin?: Admin;
    sessionToken?: string;
  }
}
