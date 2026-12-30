import { Book, type Handbook } from "./content";

export const BOOK = new Book(require("./data/handbook.json") as Handbook);
