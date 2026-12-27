export const EXAMPLE_SCHEMA = `A team project tracker.

enum Role {
  OWNER
  MEMBER
}

enum Status {
  TODO
  DOING
  DONE
}

model User {
  id        String       @id @default(uuid()) @db.Uuid
  email     String       @unique
  name      String?
  members   Membership[]
  tasks     Task[]
  comments  Comment[]
  createdAt DateTime     @default(now())
}

model Team {
  id       String       @id @default(uuid()) @db.Uuid
  name     String
  slug     String       @unique
  members  Membership[]
  projects Project[]
}

model Membership {
  userId String @db.Uuid
  teamId String @db.Uuid
  role   Role   @default(MEMBER)
  user   User   @relation(fields: [userId], references: [id], onDelete: Cascade)
  team   Team   @relation(fields: [teamId], references: [id], onDelete: Cascade)

  @@id([userId, teamId])
  @@index([teamId])
}

model Project {
  id     Int    @id @default(autoincrement())
  name   String
  teamId String @db.Uuid
  team   Team   @relation(fields: [teamId], references: [id], onDelete: Cascade)
  tasks  Task[]

  @@index([teamId])
}

model Task {
  id         Int       @id @default(autoincrement())
  title      String    @db.VarChar(200)
  status     Status    @default(TODO)
  projectId  Int
  assigneeId String?   @db.Uuid
  dueAt      DateTime?
  updatedAt  DateTime  @updatedAt
  project    Project   @relation(fields: [projectId], references: [id], onDelete: Cascade)
  assignee   User?     @relation(fields: [assigneeId], references: [id])
  comments   Comment[]

  @@index([projectId, status])
}

model Comment {
  id       Int    @id @default(autoincrement())
  body     String
  taskId   Int
  authorId String @db.Uuid
  task     Task   @relation(fields: [taskId], references: [id], onDelete: Cascade)
  author   User   @relation(fields: [authorId], references: [id])

  @@index([taskId])
}
`;
