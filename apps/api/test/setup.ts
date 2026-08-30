// NestJS's DI reads constructor parameter types via `reflect-metadata`. `main.ts` imports
// this as its first line when the app boots normally, but tests import Nest-decorated
// classes directly without ever loading main.ts, so it has to be polyfilled here instead.
import 'reflect-metadata';
