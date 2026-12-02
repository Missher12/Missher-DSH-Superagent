export interface GitHubAccount { cli: string; login: string; noreply: string }

/** GitHub adapters must opt into a configured account; local mode has none. */
export function githubAccount(deployment: { github?: GitHubAccount }): GitHubAccount {
  if (!deployment.github) throw new Error('GitHub is not connected in local mode')
  return deployment.github
}
