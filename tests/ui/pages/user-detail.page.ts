import type { Locator, Page } from '@playwright/test';

/** Fields of the detail page, each shown in a `dd` the app marks `detail-<field>`. */
export type DetailField =
  | 'name'
  | 'email'
  | 'username'
  | 'status'
  | 'access'
  | 'two-factor'
  | 'role'
  | 'country'
  | 'dob'
  | 'experience'
  | 'skills'
  | 'bio';

/** Locators and actions for one user's detail page at `/users/<id>`. */
export class UserDetailPage {
  private readonly page: Page;
  readonly accountSection: Locator;
  readonly profileSection: Locator;
  /** The avatar: an image when one was uploaded, otherwise the user's initials. */
  readonly avatar: Locator;
  readonly avatarImage: Locator;
  /** One chip per skill. */
  readonly skillChips: Locator;
  readonly editLink: Locator;
  readonly deleteButton: Locator;
  readonly protectedBadge: Locator;
  readonly protectedHint: Locator;
  readonly allUsersLink: Locator;
  readonly backToAllUsersLink: Locator;
  /** The busy card shown while the user is loading. */
  readonly loadingCard: Locator;
  readonly loadError: Locator;
  readonly notFoundTitle: Locator;

  constructor(page: Page) {
    this.page = page;
    this.accountSection = page.getByRole('region', { name: 'Account' });
    this.profileSection = page.getByRole('region', { name: 'Profile' });
    // The avatar and the field values have no accessible names, so they are found by test ID.
    this.avatar = page.getByTestId('detail-avatar');
    // The decorative image has an empty alt text, so it has no role to locate it by.
    this.avatarImage = this.avatar.locator('img');
    this.skillChips = page.getByTestId('detail-skill');
    this.editLink = page.getByRole('link', { name: 'Edit', exact: true });
    this.deleteButton = page.getByRole('button', { name: 'Delete', exact: true });
    this.protectedBadge = page.getByText('Protected', { exact: true });
    this.protectedHint = page.getByTitle("This user can't be edited or deleted");
    this.allUsersLink = page.getByRole('link', { name: 'All users' });
    this.backToAllUsersLink = page.getByRole('link', { name: 'Back to all users' });
    this.loadingCard = page.getByLabel('Loading user');
    this.loadError = page.getByText("Couldn't load this user", { exact: true });
    this.notFoundTitle = page.getByText('User not found', { exact: true });
  }

  /** Opens the detail page for a user ID (or any text, to test invalid IDs). */
  async goto(id: number | string) {
    await this.page.goto(`/users/${id}`);
  }

  /** Locates the page heading, which is the user's name. */
  getHeading(name: string) {
    return this.page.getByRole('heading', { name, level: 1 });
  }

  /** Locates the value of one field. */
  getField(field: DetailField) {
    return this.page.getByTestId(`detail-${field}`);
  }
}
