import {CLOUD_CONFIG} from './cloud-config.js';
import {createCloudAPI} from './cloud-api.js';
import {createCloudAccount} from './cloud-account.js';

export const cloudAccount=createCloudAccount({api:createCloudAPI(CLOUD_CONFIG),storage:localStorage,tabStorage:sessionStorage});
