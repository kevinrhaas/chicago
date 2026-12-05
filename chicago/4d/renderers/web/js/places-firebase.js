// The live launcher still uses the historical visit schema and separate launch grants.
export const sharedFirebaseProject = 'chicago-61643';
export const hasPlacesRules = projectId => Boolean(projectId) && projectId !== sharedFirebaseProject;
